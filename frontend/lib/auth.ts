export type {
  AdminComment,
  AdminItem,
  DocMetadata,
  EditDoc,
  RevisionDetail,
  RevisionItem,
  SaveReq,
} from "./admin/types";

export {
  adminComments,
  adminDelete,
  adminDeleteComment,
  adminDuplicate,
  adminGet,
  adminList,
  adminPreview,
  adminRemoveFromSeries,
  adminReorderBook,
  adminReorderSeries,
  adminRevision,
  adminRevisions,
  adminSave,
  adminSetFeatured,
  adminSetStatus,
  uploadImage,
} from "./admin/client";
export type { RenderDiagnostic } from "./admin/client";

export { clearToken, getToken, login, logout, setToken } from "./auth/session";
export type { LoginResult } from "./auth/session";
