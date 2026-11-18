export const FEATURE_POLICY_AUDIENCES = ['tenant', 'vendor', 'customer'] as const;

export type FeaturePolicyAudience = (typeof FEATURE_POLICY_AUDIENCES)[number];

export interface FeaturePolicyDefaults {
  master_enabled: boolean;
  default_enabled: boolean;
}

export interface FeaturePolicy extends FeaturePolicyDefaults {
  key: string;
  audience: FeaturePolicyAudience;
  label: string;
  description: string;
  granted: boolean;
  available: boolean;
  reason: string;
}

export interface FeaturePolicySubject {
  id: number;
  name: string;
  enabled: boolean | null;
  available: boolean;
  reason: string;
}
