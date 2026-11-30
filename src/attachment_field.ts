import {ensureCSS} from "./network.js"
import {gettext, staticUrl} from "./settings.js"
import {AttachmentItem, AttachmentList} from "./attachment_list.js"
import {
    FileInputField,
    FileInputValidation,
    FileInputValidationResult
} from "./file_input_field.js"

export interface AttachmentFieldOptions {
    dom: HTMLElement
    label?: string
    description?: string
    accept?: string
    multiple?: boolean
    disabled?: boolean
    items?: AttachmentItem[]
    initialFiles?: readonly File[]
    validate?: (files: File[]) => FileInputValidationResult
    /** Replaces the native picker for hosts with their own file chooser. */
    onPick?: () => File[] | Promise<File[] | void> | void
    /** Converts a newly selected file into the host-facing attachment value. */
    toAttachment?: (file: File) => Omit<AttachmentItem, "id"> & {id?: string}
    onChange?: (items: AttachmentItem[]) => void
    onRemove?: (item: AttachmentItem) => void
    onOpen?: (item: AttachmentItem) => void
    onFileAdded?: (file: File, item: AttachmentItem) => void
}

interface FieldAttachment {
    item: AttachmentItem
    file?: File
}

let attachmentFieldCounter = 0

/** A file picker and removable attachment list sharing one value. */
export class AttachmentField {
    readonly dom: HTMLElement
    readonly element: HTMLDivElement
    private readonly fileInput: FileInputField
    private readonly attachmentList: AttachmentList
    private readonly options: AttachmentFieldOptions
    private readonly initialFiles: File[]
    private attachments: FieldAttachment[]
    private disabled: boolean
    private destroyed = false
    private nextFileId = 0

    constructor(options: AttachmentFieldOptions) {
        this.options = options
        this.dom = options.dom
        this.disabled = !!options.disabled
        this.initialFiles = Array.from(options.initialFiles || [])
        this.attachments = [
            ...(options.items || []).map(item => ({item: {...item}})),
            ...this.initialFiles.map(file => ({
                item: this.fileAttachment(file),
                file
            }))
        ]
        ensureCSS(staticUrl("css/fwtoolkit/attachment_field.css"))
        this.element = document.createElement("div")
        this.element.className = "fw-attachment-field"
        this.dom.appendChild(this.element)
        this.fileInput = new FileInputField({
            id: `fw-attachment-files-${++attachmentFieldCounter}`,
            name: "attachments",
            label: options.label || gettext("Add attachments"),
            description: options.description,
            accept: options.accept,
            multiple: options.multiple,
            disabled: this.disabled,
            initialFiles: this.initialFiles,
            validate: options.validate,
            onPick: options.onPick,
            onChange: (files, validation) => this.addFiles(files, validation)
        })
        this.attachmentList = new AttachmentList({
            dom: this.element,
            items: this.getValue(),
            disabled: this.disabled,
            onRemove: item => this.removeItem(item),
            onOpen: options.onOpen
        })
        this.fileInput.element.classList.add("fw-attachment-field-input")
        this.element.prepend(this.fileInput.element)
    }

    getValue(): AttachmentItem[] {
        return this.attachments.map(({item}) => ({...item}))
    }

    setItems(items: AttachmentItem[]): void {
        if (this.destroyed) {
            return
        }
        const retainedFiles = new Map(
            this.attachments
                .filter(attachment => attachment.file)
                .map(attachment => [attachment.item.id, attachment.file!])
        )
        this.attachments = items.map(item => ({
            item: {...item},
            file: retainedFiles.get(item.id)
        }))
        this.fileInput.setFiles(this.getFiles())
        this.renderList()
    }

    setDisabled(disabled: boolean): void {
        this.disabled = disabled
        this.fileInput.setDisabled(disabled)
        this.attachmentList.setDisabled(disabled)
    }

    focus(): void {
        this.fileInput.input.focus()
    }

    destroy(): void {
        if (this.destroyed) {
            return
        }
        this.destroyed = true
        this.fileInput.destroy()
        this.attachmentList.destroy()
        this.element.remove()
        this.attachments = []
    }

    private fileAttachment(file: File): AttachmentItem {
        const mapped = this.options.toAttachment?.(file)
        const id = mapped?.id || `file-${++this.nextFileId}`
        return {
            ...mapped,
            id,
            name: mapped?.name || file.name,
            size: mapped?.size ?? file.size,
            type: mapped?.type || file.type
        }
    }

    private addFiles(files: File[], validation: FileInputValidation): void {
        if (this.destroyed) {
            return
        }
        if (files.length && validation.valid) {
            const added = files.map(file => {
                const item = this.fileAttachment(file)
                this.options.onFileAdded?.(file, {...item})
                return {item, file}
            })
            this.attachments.push(...added)
            this.fileInput.setFiles(added.map(({file}) => file))
            this.renderList()
        }
        this.options.onChange?.(this.getValue())
    }

    private getFiles(): File[] {
        return this.attachments.flatMap(attachment =>
            attachment.file ? [attachment.file] : []
        )
    }

    private removeItem(item: AttachmentItem): void {
        this.attachments = this.attachments.filter(
            attachment => attachment.item.id !== item.id
        )
        this.fileInput.setFiles(this.getFiles())
        this.options.onChange?.(this.getValue())
        this.options.onRemove?.({...item})
    }

    private renderList(): void {
        this.attachmentList.setItems(this.getValue())
    }
}
