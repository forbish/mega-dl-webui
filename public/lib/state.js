import { TASK_STATUS } from "./constants.js";
import { TreeSelection } from "./tree-selection.js";

export function emptyDownloadCounts() {
  return Object.fromEntries(
    Object.values(TASK_STATUS).map((status) => [status, 0]),
  );
}

export const state = {
  selection: new TreeSelection(),
  downloads: new Map(),
  downloadCounts: emptyDownloadCounts(),
  allDoneNotified: false,
  paused: false,
};

export const $ = (sel) => document.querySelector(sel);
export const $$ = (sel) => document.querySelectorAll(sel);
