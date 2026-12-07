'use strict';

function enableSidePanelBehavior() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
}

chrome.runtime.onInstalled.addListener(() => {
  enableSidePanelBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  enableSidePanelBehavior();
});

enableSidePanelBehavior();
