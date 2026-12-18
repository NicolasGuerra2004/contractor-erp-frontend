import { createContext, useContext } from 'react';
import type { ProjectRecord } from '../../types/project.types';

export type ClosureRequest = { id: string; offer?: boolean; record?: ProjectRecord };
export const ClosureContext = createContext<(request: ClosureRequest) => void>(() => {});
export const useClosure = () => useContext(ClosureContext);
