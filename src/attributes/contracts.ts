export interface AttributeDefinitionInput {
  key: string;
  name: string;
  short: string;
  description: string;
  unit: "分";
  parent: null;
  method: string;
  order: number;
  active: boolean;
}
export interface AttributeDefinition extends AttributeDefinitionInput {
  version: number;
  createdAt: string;
  builtin: boolean;
}
export interface AttributeDefinitionState {
  revision: number;
  definitions: AttributeDefinition[];
}
export interface AttributeDefinitionRequest {
  revision: number;
  requestKey: string;
  definition: AttributeDefinitionInput;
}
