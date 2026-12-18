import { projectFolio } from '../../types/project.types.ts';
import type { Project } from '../../types/project.types.ts';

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
