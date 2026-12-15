import {
  Car,
  Droplet,
  FileText,
  Landmark,
  Phone,
  Wallet,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ServiceType } from '../../types/debt.types';
export const serviceIcons: Record<ServiceType, LucideIcon> = {
  LUZ: Zap,
  AGUA: Droplet,
  INTERNET: Wifi,
  TELEFONIA: Phone,
  TAG: Car,
  F29: FileText,
  PATENTE: Landmark,
  OTRO: Wallet,
};
