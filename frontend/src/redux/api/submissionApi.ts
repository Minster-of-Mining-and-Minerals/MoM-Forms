import { baseApi } from "../baseApi";
import type { ChoiceOption, FieldType, FormDefinition, UploadedFile } from "../types/form";

export interface SubmissionQuestion {
  key: string;
  type: FieldType;
  label: string;
  label_am?: string | null;
  options?: ChoiceOption[];
}

export interface SubmissionRow {
  submission_id: string;
  reference_no: string;
  answers: Record<string, any>;
  language: "am" | "en";
  submitted_at: string;
  file_count: number;
}

export interface SubmissionList {
  total: number;
  totalPages: number;
  currentPage: number;
  limit: number;
  results: SubmissionRow[];
  questions: SubmissionQuestion[];
  totals: { all: number };
}

export interface SubmissionDetail extends SubmissionRow {
  form_id: string;
  version_id: string;
  ip: string | null;
  user_agent: string | null;
  version: { version_id: string; version_number: number; definition: FormDefinition };
  form: { form_id: string; name: string; name_am: string | null; slug: string };
  files: (UploadedFile & { created_at: string })[];
  newer_id: string | null;
  older_id: string | null;
}

/** form_id, page, limit, search, from, to, sort, order, and a.<key> answer filters */
export type SubmissionParams = Record<string, string | number | undefined>;

export const submissionApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSubmissions: builder.query<SubmissionList, SubmissionParams>({
      query: (params) => ({ url: "/submissions", params }),
      transformResponse: (response: any): SubmissionList => response.data,
      providesTags: ["Submission"],
    }),
    getSubmission: builder.query<SubmissionDetail, string>({
      query: (id) => `/submissions/${id}`,
      transformResponse: (response: any): SubmissionDetail => response.data,
      providesTags: (_r, _e, id) => [{ type: "Submission", id }],
    }),
  }),
});

export const { useGetSubmissionsQuery, useGetSubmissionQuery } = submissionApi;
