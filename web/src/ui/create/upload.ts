/**
 * Client-side upload checks (create-label task 27.1, Requirements 15.2, 15.5, 15.9; Delivery_Group
 * 5). Pure: no DOM, no fetch, so the checks are tested in Node (task 27.2).
 *
 * - The upload control is offered only when the Health_Endpoint reports `uploads: true` (15.2, 15.9).
 * - A file over Max_Upload_Bytes, or of a type other than PNG or JPEG, is rejected with a message
 *   that states the limit, and no Label_Request is sent (15.5).
 *
 * The Label_Server checks again (it sniffs the format from the content and checks the pixel size,
 * 64 to 6000 px); its 4xx message is shown like any other (15.8).
 */

/** Max_Upload_Bytes: 10 MiB, the same limit as the Label_Server's `MAX_UPLOAD_BYTES`. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/** The MIME types the upload control accepts; also its `accept` attribute. */
export const UPLOAD_TYPES: readonly string[] = Object.freeze(['image/png', 'image/jpeg'])

/** File-name endings used when the browser reports no MIME type. */
const UPLOAD_EXTENSIONS = /\.(png|jpe?g)$/i

const LIMIT_TEXT = `${MAX_UPLOAD_BYTES / (1024 * 1024)} MiB`

/** Copy in the ui-design style: short, no exclamation mark, no trailing period. */
export const UPLOAD_TOO_LARGE = `This picture is over the ${LIMIT_TEXT} limit`
export const UPLOAD_WRONG_TYPE = `Use a PNG or JPEG picture of up to ${LIMIT_TEXT}`

/** The parts of a `File` the check reads. */
export interface UploadCandidate {
  readonly size: number
  readonly type: string
  readonly name: string
}

export type UploadCheck = { ok: true } | { ok: false; message: string }

/** Whether the Create_Screen offers the upload control: only for a health `uploads: true`. */
export function uploadOffered(healthUploads: boolean | null): boolean {
  return healthUploads === true
}

/**
 * Checks a chosen file before any Label_Request (Requirement 15.5). The type comes from the
 * browser's MIME type, or from the file name when the browser reports none.
 */
export function checkUpload(file: UploadCandidate): UploadCheck {
  const type = file.type.trim().toLowerCase()
  const typeOk = type === '' ? UPLOAD_EXTENSIONS.test(file.name) : UPLOAD_TYPES.includes(type)
  if (!typeOk) return { ok: false, message: UPLOAD_WRONG_TYPE }
  if (!(file.size <= MAX_UPLOAD_BYTES)) return { ok: false, message: UPLOAD_TOO_LARGE }
  return { ok: true }
}
