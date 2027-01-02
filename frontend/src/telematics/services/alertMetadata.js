// Alert codes accepted by the type filter on servers without category support.
export const ALERT_CATEGORY_TYPES = {
  speed: ["FLEETEDGE_ALERT_OVERSPEED"],
  fuel: [
    "THEFT_CORROBORATED",
    "FUEL_SIPHON_SUSPECTED",
    "FUEL_GAUGE_FAULT",
    "FUEL_PARKED_LEVEL_DROP",
    "FLEETEDGE_ALERT_FUEL_DRAIN",
    "FLEETEDGE_ALERT_REFUEL",
  ],
  idle: ["IDLING_BURN_HIGH"],
};

// Presentation metadata aligned with the web Owner Alerts view.
const SEVERITY_BY_TYPE = {
  DRIVER_LOCATION_MISMATCH: "WARNING",
  FUEL_SIPHON_SUSPECTED: "CRITICAL",
  FLEETEDGE_ALERT_FUEL_DRAIN: "CRITICAL",
  FLEETEDGE_SUBSCRIPTION_EXPIRED: "WARNING",
  FLEETEDGE_REAUTH_REQUIRED: "WARNING",
  FLEETEDGE_RELINK_DUE: "WARNING",
  ADBLUE_BALANCE_FLAG: "WARNING",
  FUEL_DATA_REVIEW: "WARNING",
  IDLING_BURN_HIGH: "WARNING",
  EV_LOW_SOC: "WARNING",
  FLEETEDGE_ALERT_OVERSPEED: "WARNING",
  FLEETEDGE_SUBSCRIPTION_EXPIRING: "INFO",
  IALERT_REAUTH_REQUIRED: "WARNING",
  IALERT_RELINK_DUE: "WARNING",
  IALERT_SUBSCRIPTION_EXPIRED: "WARNING",
  IALERT_SUBSCRIPTION_EXPIRING: "INFO",
  REFUEL_ESTIMATED: "INFO",
  FLEETEDGE_ALERT_REFUEL: "INFO",
  FLEETEDGE_ALERT_GEOFENCE_ENTERED: "INFO",
  FLEETEDGE_ALERT_GEOFENCE_EXITED: "INFO",
  // Trip Economics (movement)
  DEVIATION_DETECTED: "WARNING",
  DEVIATION_IN_PROGRESS: "WARNING",
  UNAPPROVED_SERVICE_VISIT: "WARNING",
  RECONCILE_GAP: "WARNING",
  WATCHED_PLACE_VISIT: "INFO",
};
export const ALERT_TITLES = {
  FLEETEDGE_SUBSCRIPTION_EXPIRED: "Subscription expired",
  FLEETEDGE_SUBSCRIPTION_EXPIRING: "Subscription expiring",
  FLEETEDGE_REAUTH_REQUIRED: "FleetEdge re-auth needed",
  FLEETEDGE_RELINK_DUE: "FleetEdge re-link due",
  FUEL_SIPHON_SUSPECTED: "Fuel loss suspected",
  THEFT_CORROBORATED: "Fuel theft corroborated",
  FUEL_GAUGE_FAULT: "Fuel gauge fault",
  FUEL_PARKED_LEVEL_DROP: "Fuel level fell while parked",
  FUEL_DATA_REVIEW: "Fuel data review",
  ADBLUE_BALANCE_FLAG: "AdBlue balance flag",
  IDLING_BURN_HIGH: "High idling burn",
  EV_LOW_SOC: "EV low charge",
  REFUEL_ESTIMATED: "Refuel estimated",
  FLEETEDGE_ALERT_REFUEL: "Refuel alert",
  FLEETEDGE_ALERT_FUEL_DRAIN: "Fuel drain alert",
  FLEETEDGE_ALERT_GEOFENCE_ENTERED: "Geofence entered",
  FLEETEDGE_ALERT_GEOFENCE_EXITED: "Geofence exited",
  FLEETEDGE_ALERT_OVERSPEED: "Overspeed alert",
  IALERT_REAUTH_REQUIRED: "iALERT re-connect needed",
  IALERT_RELINK_DUE: "iALERT re-link due",
  IALERT_SUBSCRIPTION_EXPIRED: "iALERT plan expired",
  IALERT_SUBSCRIPTION_EXPIRING: "iALERT plan expiring",
  DEVIATION_DETECTED: "Deviation detected",
  DEVIATION_IN_PROGRESS: "Deviation in progress",
  UNAPPROVED_SERVICE_VISIT: "Unapproved service visit",
  WATCHED_PLACE_VISIT: "Watched place visit",
  RECONCILE_GAP: "Fuel reconcile gap",
};
export function alertSeverity(type, reportedSeverity) {
  return { CRITICAL: "critical", WARNING: "caution", INFO: "info" }[
    String(reportedSeverity || SEVERITY_BY_TYPE[type] || "WARNING").toUpperCase()
  ] || "caution";
}
