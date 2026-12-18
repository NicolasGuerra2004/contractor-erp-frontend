use tauri::ipc::{InvokeBody, Request};
use tauri_plugin_dialog::DialogExt;

fn extension(data: &[u8]) -> Result<&'static str, &'static str> {
    if data.len() > 10 * 1024 * 1024 {
        return Err("size");
    }
    if data.starts_with(b"PK\x03\x04")
        && [
            b"[Content_Types].xml".as_slice(),
            b"xl/workbook.xml",
            b"xl/worksheets/sheet1.xml",
        ]
        .iter()
        .all(|part| data.windows(part.len()).any(|s| s == *part))
    {
        return Ok("xlsx");
    }
    if data.starts_with(b"%PDF-") {
        Ok("pdf")
    } else if data.starts_with(b"\x89PNG\r\n\x1a\n") {
        Ok("png")
    } else if data.starts_with(b"\xff\xd8\xff") {
        Ok("jpg")
    } else if data.starts_with(b"RIFF") && data.get(8..12) == Some(b"WEBP") {
        Ok("webp")
    } else {
        Err("format")
    }
}

fn suggested_name(name: Option<&str>, ext: &str) -> String {
    let stem = name
        .and_then(|s| s.rsplit_once('.'))
        .map(|p| p.0)
        .filter(|s| {
            !s.is_empty()
                && s.len() <= 110
                && s.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        })
        .filter(|s| {
            let upper = s.to_ascii_uppercase();
            !matches!(upper.as_str(), "CON" | "NUL" | "PRN" | "AUX")
                && !(upper.len() == 4
                    && (upper.starts_with("COM") || upper.starts_with("LPT"))
                    && upper.as_bytes()[3].is_ascii_digit())
        })
        .unwrap_or("documento");
    format!("{stem}.{ext}")
}

// The webview never supplies a path or receives filesystem permissions.
#[tauri::command]
async fn save_document(app: tauri::AppHandle, request: Request<'_>) -> Result<bool, &'static str> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("format");
    };
    let ext = extension(bytes)?;
    let selected = app
        .dialog()
        .file()
        .set_file_name(suggested_name(
            request
                .headers()
                .get("x-document-name")
                .and_then(|n| n.to_str().ok()),
            ext,
        ))
        .add_filter("Documento", &[ext])
        .blocking_save_file();
    let Some(selected) = selected else {
        return Ok(false);
    };
    let path = selected.into_path().map_err(|_| "path")?;
    write_selected(&path, bytes, ext)?;
    Ok(true)
}

fn write_selected(path: &std::path::Path, bytes: &[u8], ext: &str) -> Result<(), &'static str> {
    if !path
        .extension()
        .is_some_and(|s| s.eq_ignore_ascii_case(ext))
    {
        return Err("extension");
    }
    std::fs::write(path, bytes).map_err(|_| "write")
}

#[tauri::command]
fn updates_enabled(app: tauri::AppHandle) -> bool {
    app.config().plugins.0.get("updater").is_some_and(|c| {
        c["pubkey"].as_str().is_some_and(|s| !s.is_empty())
            && c["endpoints"][0]
                .as_str()
                .is_some_and(|s| s.starts_with("https://"))
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![save_document, updates_enabled])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}

#[cfg(test)]
mod tests {
    use super::{extension, suggested_name, write_selected};
    #[test]
    fn only_safe_suggestions_and_content_extension() {
        assert_eq!(
            suggested_name(Some("Folio-1_OC-32.exe"), "pdf"),
            "Folio-1_OC-32.pdf"
        );
        for name in ["../path.pdf", "NUL.pdf", "LPT1.pdf"] {
            assert_eq!(suggested_name(Some(name), "pdf"), "documento.pdf");
        }
    }

    #[test]
    fn writes_only_the_selected_document_type() {
        let path = std::env::temp_dir().join(format!("contractor-{}-test.pdf", std::process::id()));
        assert!(!path.exists());
        let data = b"%PDF-1.7\n%%EOF";
        let ext = extension(data).unwrap();
        assert!(write_selected(&path.with_extension("exe"), data, ext).is_err());
        write_selected(&path, data, ext).unwrap();
        let result = std::fs::read(&path).unwrap();
        std::fs::remove_file(path).unwrap();
        assert_eq!(result, data);
    }
    #[test]
    fn only_document_formats_and_bounded_binary_size() {
        assert_eq!(extension(b"%PDF-1.7"), Ok("pdf"));
        assert_eq!(extension(b"RIFF1234WEBP"), Ok("webp"));
        assert_eq!(extension(b"\xff\xd8\xff"), Ok("jpg"));
        assert_eq!(extension(b"\x89PNG\r\n\x1a\n"), Ok("png"));
        assert!(extension(b"PK\x03\x04ordinary.zip").is_err());
        assert_eq!(
            extension(b"PK\x03\x04[Content_Types].xmlxl/workbook.xmlxl/worksheets/sheet1.xml"),
            Ok("xlsx")
        );
        assert!(extension(b"<script>").is_err());
        assert!(extension(&vec![0; 10485761]).is_err());
    }
}
