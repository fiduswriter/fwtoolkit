export interface DirectoryPathEntry {
    /** Opaque host identity. An empty ID is allowed for a host-defined root. */
    id: string;
    label: string;
}
export interface DirectoryEntry {
    /** Opaque, non-empty host identity; never parsed as a path. */
    id: string;
    label: string;
    kind: "folder" | "file" | "other";
    disabled?: boolean;
    /** Opaque host metadata. It is passed back to callbacks, not rendered. */
    metadata?: Record<string, unknown>;
}
export interface DirectoryNavigatorOptions {
    dom: HTMLElement;
    path?: DirectoryPathEntry[];
    entries?: DirectoryEntry[];
    loading?: boolean;
    error?: string | null;
    disabled?: boolean;
    busy?: boolean;
    emptyMessage?: string;
    /** The host decides how a requested breadcrumb/folder path is loaded. */
    onNavigate?: (path: DirectoryPathEntry[]) => void | Promise<void>;
    onOpen?: (entry: DirectoryEntry) => void | Promise<void>;
    onRefresh?: () => void | Promise<void>;
}
/**
 * A directory view whose path and contents are owned by the host. It performs
 * no provider I/O, path parsing, authentication, or credential storage.
 */
export declare class DirectoryNavigator {
    readonly dom: HTMLElement;
    readonly element: HTMLElement;
    private readonly options;
    private readonly breadcrumbElement;
    private readonly listElement;
    private readonly statusElement;
    private readonly loadingElement;
    private readonly emptyElement;
    private readonly errorElement;
    private readonly errorMessageElement;
    private readonly refreshButton;
    private readonly retryButton;
    private readonly pathElements;
    private readonly entryElements;
    private path;
    private entries;
    private loading;
    private error;
    private disabled;
    private busy;
    private pendingActions;
    private statusOverride;
    private destroyed;
    constructor(options: DirectoryNavigatorOptions);
    getPath(): DirectoryPathEntry[];
    /** Replace the host-owned breadcrumb path without requesting navigation. */
    setPath(path: DirectoryPathEntry[]): void;
    /** Replace the current directory listing without performing provider I/O. */
    setEntries(entries: DirectoryEntry[]): void;
    setLoading(loading: boolean): void;
    setError(error: string | null): void;
    setDisabled(disabled: boolean): void;
    /** Manually mark the view busy; callback promises also manage this state. */
    setBusy(busy: boolean): void;
    /** Invoke the host refresh hook, or the error retry action. */
    refresh(): void;
    destroy(): void;
    private isBusy;
    private renderBreadcrumbs;
    private renderEntries;
    private renderState;
    private statusMessage;
    private readonly handleClick;
    private readonly handleKeydown;
    private runHostAction;
    private actionFailed;
    private captureFocus;
    private restoreFocus;
}
//# sourceMappingURL=directory_navigator.d.ts.map