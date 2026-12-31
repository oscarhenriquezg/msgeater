export interface AssociationStatus {
  platform: string;
  available: boolean;
  associated: string[];
}

export interface AssociationApi {
  associationStatus(): Promise<AssociationStatus>;
  associateTypes(exts: string[]): Promise<AssociationStatus>;
}
