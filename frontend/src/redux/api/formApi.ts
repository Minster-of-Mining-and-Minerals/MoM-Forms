import { baseApi } from "../baseApi";
import { FormDefinition, FormDetail, FormListItem, FormPeopleLists, FormSettings, FormVersionFull } from "../types/form";

const formTags = (id: string) => [{ type: "Form" as const, id }, "Form" as const];

/** Forms: list, settings and versions (draft → publish). */
export const formApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getForms: builder.query<FormListItem[], { search?: string; is_active?: boolean } | void>({
      query: (params) => ({ url: "/forms", params: params || undefined }),
      transformResponse: (response: any): FormListItem[] => response.data ?? [],
      providesTags: ["Form"],
    }),

    getFormById: builder.query<FormDetail, string>({
      query: (id) => `/forms/${id}`,
      transformResponse: (response: any): FormDetail => response.data,
      providesTags: (_r, _e, id) => [{ type: "Form", id }],
    }),

    getFormVersion: builder.query<FormVersionFull, { formId: string; versionId: string }>({
      query: ({ formId, versionId }) => `/forms/${formId}/versions/${versionId}`,
      transformResponse: (response: any): FormVersionFull => response.data,
    }),

    createForm: builder.mutation<FormDetail, Partial<FormSettings> & { name: string }>({
      query: (body) => ({ url: "/forms", method: "POST", body }),
      transformResponse: (response: any): FormDetail => response.data,
      invalidatesTags: ["Form"],
    }),

    updateForm: builder.mutation<FormDetail, { id: string; data: Partial<FormSettings> }>({
      query: ({ id, data }) => ({ url: `/forms/${id}`, method: "PUT", body: data }),
      transformResponse: (response: any): FormDetail => response.data,
      invalidatesTags: (_r, _e, { id }) => formTags(id),
    }),

    /** Only a form nobody registered with (the backend checks). */
    deleteForm: builder.mutation<unknown, string>({
      query: (id) => ({ url: `/forms/${id}`, method: "DELETE" }),
      invalidatesTags: ["Form"],
    }),

    createDraft: builder.mutation<FormDetail, string>({
      query: (id) => ({ url: `/forms/${id}/draft`, method: "POST" }),
      transformResponse: (response: any): FormDetail => response.data,
      invalidatesTags: (_r, _e, id) => formTags(id),
    }),

    saveDraft: builder.mutation<FormDetail, { id: string; definition: FormDefinition; change_note?: string | null }>({
      query: ({ id, definition, change_note }) => ({ url: `/forms/${id}/draft`, method: "PUT", body: { definition, change_note } }),
      transformResponse: (response: any): FormDetail => response.data,
      // The editor keeps its own copy while editing; the page refreshes when it closes
      invalidatesTags: [],
    }),

    discardDraft: builder.mutation<FormDetail, string>({
      query: (id) => ({ url: `/forms/${id}/draft`, method: "DELETE" }),
      transformResponse: (response: any): FormDetail => response.data,
      invalidatesTags: (_r, _e, id) => formTags(id),
    }),

    publishDraft: builder.mutation<FormDetail, { id: string; change_note?: string | null }>({
      query: ({ id, change_note }) => ({ url: `/forms/${id}/publish`, method: "POST", body: { change_note } }),
      transformResponse: (response: any): FormDetail => response.data,
      invalidatesTags: (_r, _e, { id }) => formTags(id),
    }),

    /** Who may work with a form (also changed in the user windows, hence the User tag). */
    getFormPeople: builder.query<FormPeopleLists, string>({
      query: (id) => `/forms/${id}/people`,
      transformResponse: (response: any): FormPeopleLists => response.data,
      providesTags: ["User"],
    }),
    addFormPerson: builder.mutation<unknown, { formId: string; userId: string }>({
      query: ({ formId, userId }) => ({ url: `/forms/${formId}/people`, method: "POST", body: { user_id: userId } }),
      invalidatesTags: ["User"],
    }),
    removeFormPerson: builder.mutation<unknown, { formId: string; userId: string }>({
      query: ({ formId, userId }) => ({ url: `/forms/${formId}/people/${userId}`, method: "DELETE" }),
      invalidatesTags: ["User"],
    }),
  }),
});

export const {
  useGetFormsQuery,
  useGetFormByIdQuery,
  useGetFormVersionQuery,
  useCreateFormMutation,
  useUpdateFormMutation,
  useDeleteFormMutation,
  useCreateDraftMutation,
  useSaveDraftMutation,
  useDiscardDraftMutation,
  usePublishDraftMutation,
  useGetFormPeopleQuery,
  useAddFormPersonMutation,
  useRemoveFormPersonMutation,
} = formApi;
