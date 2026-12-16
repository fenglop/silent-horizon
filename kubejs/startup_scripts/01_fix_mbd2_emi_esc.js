// 修复：在 /mbd2_editor 中点进 EMI 配方详情页后按 ESC 崩溃 (editor is null while creating a menu tab file)
//
// 根因（已核对 LDLib 1.0.52.a + EMI 1.1.24 字节码）：
//   1. 从 /mbd2_editor 跳进 EMI 配方页时，LDLib 的 closeListener 会将 Editor.INSTANCE 置为 null；
//   2. 在 EMI 配方页按 ESC 时，EmiHistory.pop() 尝试重新打开旧的编辑器界面，
//      MenuTab.<init> 检测到 Editor.INSTANCE == null 抛出 RuntimeException 崩溃。
//
// 修复原理：
//   监听客户端 Forge 事件 ScreenEvent$Opening（在界面 init() 执行之前触发）。
//   若即将打开的是包含 LDLib Editor 的 ModularUIGuiContainer 且 Editor.INSTANCE 为 null，
//   提前恢复 Editor.INSTANCE，使按 ESC 后能安全返回编辑器而不崩溃。
//
// 安全限制：仅客户端生效，独立服务端直接跳过，绝不加载客户端类；使用 IIFE 隔离作用域避免与全局绑定冲突。
(() => {
  if (!Platform.isClientEnvironment()) return

  let ModularUIGuiContainerCls = Java.loadClass('com.lowdragmc.lowdraglib.gui.modular.ModularUIGuiContainer')
  let EditorCls = Java.loadClass('com.lowdragmc.lowdraglib.gui.editor.ui.Editor')

  ForgeEvents.onEvent('net.minecraftforge.client.event.ScreenEvent$Opening', event => {
    let next = event.getNewScreen()
    if (!(next instanceof ModularUIGuiContainerCls)) return

    let ui = next.modularUI
    if (!ui || !ui.mainGroup) return

    let editor = null
    if (ui.mainGroup instanceof EditorCls) {
      editor = ui.mainGroup
    } else if (ui.mainGroup.widgets) {
      let widgets = ui.mainGroup.widgets
      for (let i = 0; i < widgets.size(); i++) {
        let w = widgets.get(i)
        if (w instanceof EditorCls) {
          editor = w
          break
        }
      }
    }

    if (editor != null && EditorCls.INSTANCE == null) {
      EditorCls.INSTANCE = editor
      console.info('[Silent Horizon] Restored LDLib Editor.INSTANCE on screen reopen to prevent EMI ESC crash.')
    }
  })
})()
