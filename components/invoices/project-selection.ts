import { compactRut, validRut } from '../clients/rut.ts';
import { projectFolio } from '../../types/project.types.ts';
import type { Project, ProjectRecord } from '../../types/project.types.ts';

type RelatedProject = Pick<Project, 'sheet' | 'additional_number' | 'commercial_sheet'>;
type ProjectCandidate = RelatedProject & {
  related_projects?: RelatedProject[];
};

export function isAmbiguousBaseReference(reference: string, project: ProjectCandidate) {
  return (
    /^\d+$/.test(reference) &&
    String(project.sheet) === reference &&
    !!project.related_projects?.length
  );
}

export function isExactInvoiceProjectMatch(reference: string, project: ProjectCandidate) {
  return (
    projectFolio(project) === reference && !isAmbiguousBaseReference(reference, project)
  );
}

export function compareInvoiceProject(
  imported: { sheet: string; customer: string; rut: string } | undefined,
  suggested: ProjectRecord | undefined,
  selected: ProjectRecord | undefined,
) {
  const ambiguousBase =
    !!imported?.sheet && !!suggested && isAmbiguousBaseReference(imported.sheet, suggested);
  const match =
    imported &&
    suggested &&
    isExactInvoiceProjectMatch(imported.sheet, suggested) &&
    validRut(imported.rut) &&
    compactRut(suggested.client.rut) === compactRut(imported.rut)
      ? suggested
      : undefined;
  const different =
    !!imported &&
    !!selected &&
    ((!!imported.rut && compactRut(imported.rut) !== compactRut(selected.client.rut)) ||
      (!!imported.customer &&
        imported.customer.toLocaleLowerCase('es').trim() !==
          selected.client.name.toLocaleLowerCase('es').trim()));
  const otherSheet =
    !!imported?.sheet && !!selected && projectFolio(selected) !== imported.sheet;
  return { ambiguousBase, match, different, otherSheet };
}
