    const plugin = { name: NS, inject: ['slots', 'locale', 'layout'], apply }
    // Smoke-test hook: expose internal components only when a test harness asks for them.
    if (globalThis.__DSH_CREATOR_TEST__) {
      plugin.__test = {
        CreatorApp, HomeView, WorkspaceView, BlueprintView, StoryboardGrid, WorkbenchView, PreviewMonitor, Timeline,
        ElementInspector, AssetsView, AgentDock, DecisionTray, TaskQueue, RightRail, ModelConfigModal, ShortcutsModal,
        FinalCutView, makeTranslator, STRINGS,
      }
    }
    return plugin
  },
})
