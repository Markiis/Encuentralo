const sharedState = {
    view: "home",
    category: null,
    documents: [],
    categories: [],
    selecting: false,
    selected: new Set(),
    preferences: { name: "", theme: "light", view: "home", order: "new", reminder: "30" },
    currentPreviewDocument: null,
    backupBusy: false,
    deletingAll: false,
    refreshBackupLast: null,
    reminderDismissed: false,
};

const settingsOperationBusy = () => sharedState.deletingAll || sharedState.backupBusy === true;

const categoryName = (id) => sharedState.categories.find((c) => c.id === id)?.name || "Otros";

export { sharedState, settingsOperationBusy, categoryName };
