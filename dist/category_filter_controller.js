import { ensureCSS } from "./network.js";
import { gettext, staticUrl } from "./settings.js";
let categoryFilterIdCounter = 0;
export class CategoryFilterController {
    constructor(options) {
        this.options = options;
        ensureCSS(staticUrl("css/fwtoolkit/category_filter_controller.css"));
        this.menu = options.menu;
        this.menuItemId = options.menuItemId;
        this.categories = options.categories.map(category => ({ ...category }));
        this.selectedId = options.selectedId || null;
        this.allLabel = options.allLabel || gettext("All categories");
        const item = this.menu.model.content.find(menuItem => menuItem.id === options.menuItemId &&
            menuItem.type === "dropdown");
        if (!item) {
            throw new Error("Category filter menu item not found");
        }
        this.item = item;
        this.original = {
            ...item,
            content: item.content.map(option => ({ ...option }))
        };
        this.status = document.createElement("div");
        this.status.id = `fw-category-filter-status-${++categoryFilterIdCounter}`;
        this.status.className = "fw-category-filter-status";
        this.status.setAttribute("role", "status");
        this.status.setAttribute("aria-live", "polite");
        this.status.setAttribute("aria-atomic", "true");
        document.body.appendChild(this.status);
        this.syncMenu();
    }
    get selectedCategory() {
        return (this.categories.find(category => category.id === this.selectedId) ||
            null);
    }
    setCategories(categories) {
        this.categories = categories.map(category => ({ ...category }));
        if (this.selectedId &&
            !this.categories.some(category => category.id === this.selectedId)) {
            this.selectedId = null;
        }
        this.syncMenu();
        this.emitChange();
    }
    setSelected(id) {
        if (id !== null &&
            !this.categories.some(category => category.id === id)) {
            return;
        }
        this.selectedId = id;
        this.syncMenu();
        this.emitChange();
        this.status.textContent = this.selectedCategory?.label || this.allLabel;
    }
    destroy() {
        this.item.title = this.original.title;
        this.item.content = this.original.content;
        this.item.open = this.original.open;
        this.item.selectedIndex = this.original.selectedIndex;
        this.menu.update();
        this.status.remove();
    }
    syncMenu() {
        const all = { id: "", label: this.allLabel };
        const categories = [all, ...this.categories];
        this.item.title = this.selectedCategory?.label || this.allLabel;
        this.item.open = false;
        this.item.selectedIndex = Math.max(0, categories.findIndex(category => category.id === this.selectedId));
        this.item.content = categories.map(category => ({
            id: category.id,
            title: category.label,
            action: () => this.setSelected(category.id || null)
        }));
        this.menu.update();
    }
    emitChange() {
        const category = this.selectedCategory;
        this.options.onChange?.(category ? { ...category } : null);
        this.options.onFilter?.(category?.id || null, category ? { ...category } : null);
    }
}
//# sourceMappingURL=category_filter_controller.js.map