import { API_ENDPOINTS } from "@/config/api.config";
import { apiRequest } from "@/lib/apiClient";

const U = API_ENDPOINTS.FINANCE.ADVISOR;
const CHANGED = "fin-alerts-changed"; // an alert was closed or the checks ran: the bar reads again

export const advisorApi = {
  critical: () => apiRequest({ url: U.CRITICAL }),
  overview: () => apiRequest({ url: U.OVERVIEW }),
  acknowledge: (id, note) => apiRequest({ url: `${U.ALERTS}/${id}/acknowledge`, method: "POST", data: { note } }),
  resolve: (id, note) => apiRequest({ url: `${U.ALERTS}/${id}/resolve`, method: "POST", data: { note } }),
  run: () => apiRequest({ url: U.RUN, method: "POST", data: {} }),
  analyse: () => apiRequest({ url: U.ANALYSE, method: "POST", data: {} }),
  saveSettings: (changes) => apiRequest({ url: U.SETTINGS, method: "PUT", data: changes }),
};

export const alertsChanged = () => window.dispatchEvent(new Event(CHANGED));
export const onAlertsChanged = (fn) => {
  window.addEventListener(CHANGED, fn);
  return () => window.removeEventListener(CHANGED, fn);
};

export const sureness = (n) => `${n >= 85 ? "High" : n >= 65 ? "Medium" : "Low"} (${n}%)`;
