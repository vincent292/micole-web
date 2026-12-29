import type {
  RegistrationGateway,
  Result,
  SearchRequest,
  SearchResponse,
} from "./registrationGateway";
import { rpc } from "./repository";

export async function searchRegistrationStudents({
  schoolId,
  campaignId,
  query,
  by,
  cursor,
}: SearchRequest): Promise<Result<SearchResponse>> {
  try {
    return await rpc<Result<SearchResponse>>("registration_search_v2", {
      p_school_id: schoolId,
      p_campaign_id: campaignId,
      p_query: query.trim(),
      p_by: by,
      p_cursor: cursor ?? null,
    });
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "42501" || code === "PGRST301")
      return { ok: false, error: { code: "FORBIDDEN" } };
    if (code === "22P02")
      return { ok: false, error: { code: "VALIDATION" } };
    return { ok: false, error: { code: "NETWORK_ERROR" } };
  }
}

export const registrationSearchGateway: Pick<RegistrationGateway, "search"> = {
  search: searchRegistrationStudents,
};
