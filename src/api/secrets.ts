import type { CompanySecret, SecretProviderDescriptor, SecretProvider } from "@/lib/shared";
import { isTauri, tauriApi } from "./tauri-client";
import { api } from "./client";

// Local type for Tauri API (snake_case from Rust)
interface TauriSecret {
  id: string;
  company_id: string;
  key: string;
  provider: string;
  external_ref: string | null;
  latest_version: number;
  description: string | null;
  created_by_agent_id: string | null;
  created_by_user_id: string | null;
  rotated_at: string | null;
  created_at: string;
  updated_at: string;
}

interface TauriSecretWithMaskedValue {
  secret: TauriSecret;
  masked_value: string;
}

// Transform snake_case to camelCase for shared type
function transformSecret(ts: TauriSecret): CompanySecret {
  return {
    id: ts.id,
    companyId: ts.company_id,
    name: ts.key,
    provider: ts.provider as SecretProvider,
    externalRef: ts.external_ref,
    latestVersion: ts.latest_version,
    description: ts.description,
    createdByAgentId: ts.created_by_agent_id,
    createdByUserId: ts.created_by_user_id,
    createdAt: new Date(ts.created_at),
    updatedAt: new Date(ts.updated_at),
  };
}

// Tauri API
export const tauriSecretsApi = {
  list: async (companyId: string): Promise<CompanySecret[]> => {
    const result = await tauriApi.get<TauriSecretWithMaskedValue[]>("list_secrets", { companyId });
    return result.map(s => transformSecret(s.secret));
  },
  get: async (id: string): Promise<CompanySecret> => {
    const result = await tauriApi.get<TauriSecretWithMaskedValue>("get_secret", { id });
    return transformSecret(result.secret);
  },
  getValue: (id: string) =>
    tauriApi.get<string>("get_secret_value", { id }),
  create: (data: {
    companyId: string;
    name: string;
    value: string;
    provider?: SecretProvider;
    description?: string | null;
    externalRef?: string | null;
  }) => tauriApi.post<TauriSecret>("create_secret", {
    company_id: data.companyId,
    key: data.name,
    value: data.value,
    description: data.description,
    external_ref: data.externalRef,
    created_by_agent_id: null,
    created_by_user_id: null,
  }).then(transformSecret),
  update: (
    id: string,
    data: { name?: string; description?: string | null; externalRef?: string | null },
  ) => tauriApi.patch<TauriSecret>("update_secret", {
    id,
    input: {
      name: data.name,
      description: data.description,
      external_ref: data.externalRef,
    },
  }).then(transformSecret),
  rotate: (
    id: string,
    data: { value: string; externalRef?: string | null },
  ) => tauriApi.post<TauriSecret>("rotate_secret", {
    id,
    input: {
      value: data.value,
      external_ref: data.externalRef,
    },
  }).then(transformSecret),
  delete: (id: string) =>
    tauriApi.delete<{ ok: true }>("delete_secret", { id }),
  listVersions: (id: string) =>
    tauriApi.get<{ id: string; company_secret_id: string; version: number; created_at: string }[]>("list_secret_versions", { id }),
};

// HTTP API
export const secretsHttpApi = {
  list: (companyId: string) => api.get<CompanySecret[]>(`/companies/${companyId}/secrets`),
  providers: (companyId: string) =>
    api.get<SecretProviderDescriptor[]>(`/companies/${companyId}/secret-providers`),
  create: (
    companyId: string,
    data: {
      name: string;
      value: string;
      provider?: SecretProvider;
      description?: string | null;
      externalRef?: string | null;
    },
  ) => api.post<CompanySecret>(`/companies/${companyId}/secrets`, data),
  rotate: (id: string, data: { value: string; externalRef?: string | null }) =>
    api.post<CompanySecret>(`/secrets/${id}/rotate`, data),
  update: (
    id: string,
    data: { name?: string; description?: string | null; externalRef?: string | null },
  ) => api.patch<CompanySecret>(`/secrets/${id}`, data),
  remove: (id: string) => api.delete<{ ok: true }>(`/secrets/${id}`),
};

export const secretsApi = isTauri() ? {
  list: tauriSecretsApi.list,
  get: tauriSecretsApi.get,
  getValue: tauriSecretsApi.getValue,
  create: (companyId: string, data: Parameters<typeof secretsHttpApi.create>[1]) =>
    tauriSecretsApi.create({ ...data, companyId }),
  update: (id: string, data: Parameters<typeof secretsHttpApi.update>[1]) =>
    tauriSecretsApi.update(id, data),
  rotate: (id: string, data: Parameters<typeof secretsHttpApi.rotate>[1]) =>
    tauriSecretsApi.rotate(id, data),
  remove: (id: string) => tauriSecretsApi.delete(id),
  listVersions: (id: string) => tauriSecretsApi.listVersions(id),
} : {
  list: secretsHttpApi.list,
  get: async (id: string) => { throw new Error("Not implemented"); },
  getValue: async (id: string) => { throw new Error("Not implemented"); },
  create: secretsHttpApi.create,
  update: secretsHttpApi.update,
  rotate: secretsHttpApi.rotate,
  remove: secretsHttpApi.remove,
  listVersions: async () => { throw new Error("Not implemented"); },
};
