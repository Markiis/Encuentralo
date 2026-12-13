import { registerDocumentRefresh } from "./core/document-refresh.js";
import { loadDocuments } from "./features/documents.js";
import "./features/backup.js";
import { initializeFavorites } from "./features/favorites.js";
import { initializeSettings } from "./features/settings.js";
import { initializeCategories } from "./features/categories.js";

registerDocumentRefresh(loadDocuments);
initializeFavorites();
initializeSettings();
initializeCategories();

import "./core/pwa.js";
