import { OverviewMenuItem } from "./overview_menu.js";
export interface CategoryOption {
    id: string;
    label: string;
}
export interface CategoryMenuAdapter {
    model: {
        content: OverviewMenuItem[];
    };
    update: () => void;
}
export interface CategoryFilterControllerOptions {
    menu: CategoryMenuAdapter;
    menuItemId: string;
    categories: CategoryOption[];
    allLabel?: string;
    selectedId?: string | null;
    onChange?: (category: CategoryOption | null) => void;
    onFilter?: (categoryId: string | null, category: CategoryOption | null) => void;
}
export declare class CategoryFilterController {
    private readonly menu;
    private readonly menuItemId;
    private categories;
    private selectedId;
    private readonly allLabel;
    private readonly options;
    private readonly item;
    private readonly original;
    private readonly status;
    constructor(options: CategoryFilterControllerOptions);
    get selectedCategory(): CategoryOption | null;
    setCategories(categories: CategoryOption[]): void;
    setSelected(id: string | null): void;
    destroy(): void;
    private syncMenu;
    private emitChange;
}
//# sourceMappingURL=category_filter_controller.d.ts.map