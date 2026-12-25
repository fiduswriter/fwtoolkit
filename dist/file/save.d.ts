export interface SaveFileOptions {
    /** Exact filename, including its extension. Defaults to File.name. */
    fileName?: string;
    /** Overrides the Blob MIME type without changing its bytes. */
    mimeType?: string;
    signal?: AbortSignal;
}
export interface SaveBlobOptions extends SaveFileOptions {
    fileName: string;
}
export interface SaveFilePickerAcceptType {
    description?: string;
    accept: Record<string, string[]>;
}
export interface SaveFilePickerOptions {
    suggestedName?: string;
    types?: SaveFilePickerAcceptType[];
}
export interface FileSystemWritableFileStream {
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
    abort?(): Promise<void>;
}
export interface SaveFileHandle {
    createWritable(): Promise<FileSystemWritableFileStream>;
}
export type SaveFilePicker = (options?: SaveFilePickerOptions) => Promise<SaveFileHandle>;
export type SaveFileResult = {
    status: "saved";
    method: "picker" | "download";
    fileName: string;
} | {
    status: "cancelled";
} | {
    status: "error";
    error: unknown;
};
/** Save a File or Blob with the native save picker when available. Cancellation
 * is returned as a result; other failures are returned rather than thrown. */
export declare const saveFile: (data: Blob, options?: SaveFileOptions) => Promise<SaveFileResult>;
/** Save a Blob under an explicit filename and preserve its supplied extension. */
export declare const saveBlob: (blob: Blob, options: SaveBlobOptions) => Promise<SaveFileResult>;
//# sourceMappingURL=save.d.ts.map