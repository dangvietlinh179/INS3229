export type TenantRole =
  | 'SHIPPING_LINE'
  | 'FORWARDER'
  | 'TRUCKER'
  | 'TERMINAL'
  | 'CUSTOMS';

export type CustomsStatus = 'CLEAR' | 'HOLD' | 'INSPECTION';
export type PaymentStatus = 'PAID' | 'UNPAID';
export type TasBookingStatus =
  | 'UNBOOKED'
  | 'SOFT_HOLD'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'GATE_OUT_CLOSED';

export interface Tenant {
  id: string;
  name: string;
  role: TenantRole;
  code: string;
  channelType: string;
  active: boolean;
}

export interface ContainerRecord {
  id: string;
  tenantId: string;
  containerNo: string;
  isoCheckValid: boolean;
  blNo: string;
  vesselName: string;
  voyageNo: string;
  shippingLine: string;
  forwarderTenant: string;
  truckerTenant: string | null;
  truckPlate: string | null;
  sizeType: string;
  yardBlock: string;
  edoNumber: string;
  edoValid: boolean;
  edoExpiry: string;
  customsStatus: CustomsStatus;
  declarationNo: string | null;
  paymentStatus: PaymentStatus;
  paymentMethod: string | null;
  tasStatus: TasBookingStatus;
  bookedDate: string | null;
  bookedSlot: number | null;
  bookedSlotLabel: string | null;
  dualExportContainerNo: string | null;
  qrToken: string | null;
  preMarshalled: boolean;
  eirNo: string | null;
  edifactSource: string | null;
  rekeyCountSaved: number;
  preValidationPassed: boolean;
  updatedAt: string;
  createdAt: string;
}

export type SlotHealthStatus = 'GREEN' | 'AMBER' | 'FULL';

export interface TasSlot {
  slotIndex: number;
  label: string;
  startHour: number;
  quota: number;
  booked: number;
  softHolds: number;
  totalReserved: number;
  available: number;
  fillRate: number;
  utilizationRho: number;
  expectedWaitMin: number;
  status: SlotHealthStatus;
}

export interface WebhookEventRecord {
  id: string;
  eventType: string;
  sourceActor: string;
  targetActors: string[];
  containerNo: string | null;
  tenantId: string;
  deliveryMode: 'QUEUE_PUSH' | 'SYNC_FALLBACK';
  latencyMs: number;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface EirRecord {
  eirNo: string;
  containerId: string;
  containerNo: string;
  blNo: string;
  truckPlate: string;
  slotLabel: string;
  yardBlock: string;
  dualExportContainerNo: string | null;
  gateLane: string;
  processingSec: number;
  r2ObjectKey: string | null;
  signatureHash: string;
  closedAt: string;
}

export interface CloudLayerInfo {
  layer: number;
  nameEn: string;
  nameVi: string;
  cloudflareServices: string[];
  pcsComponentsEn: string;
  pcsComponentsVi: string;
  slaTarget: string;
  rtoRpoStrategyEn: string;
  rtoRpoStrategyVi: string;
  painPointsSolved: string[];
}

export interface AppStateResponse {
  ok?: boolean;
  date: string;
  containers: ContainerRecord[];
  slots: TasSlot[];
  webhooks: WebhookEventRecord[];
  eirRecords: EirRecord[];
  tenants: Tenant[];
  sampleEdifact?: Record<'COPRAR' | 'BAPLIE' | 'CODECO', string>;
  cloudArchitecture: CloudLayerInfo[];
}

export interface EdifactParsedContainer {
  containerNo: string;
  isoValid: boolean;
  expectedCheckDigit: number | null;
  sizeType: string;
  blNo: string;
  grossWeightKg: number | null;
  yardOrStowageLoc: string;
  status: string;
}

export interface EdifactParseResponse {
  valid: boolean;
  messageType: 'COPRAR' | 'BAPLIE' | 'CODECO' | 'UNKNOWN';
  sender: string;
  recipient: string;
  interchangeRef: string;
  vesselName: string;
  voyageNo: string;
  callSign: string;
  portOfDischarge: string;
  containers: EdifactParsedContainer[];
  canonicalJson: Record<string, unknown>;
  segmentCount: number;
  warnings: string[];
}

// Harmonize Browser DOM fetch Response.json() default type parameter when paired with workerd runtime types
declare global {
  interface Response {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    json<T = any>(): Promise<T>;
  }
}

