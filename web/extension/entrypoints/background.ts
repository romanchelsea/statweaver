import { defineBackground } from 'wxt/utils/define-background';
import { installUaRule } from '../lib/ua-rule';

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(() => void installUaRule());
  chrome.runtime.onStartup.addListener(() => void installUaRule());
});
