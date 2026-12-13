import { text } from "./i18n";
import type { Service } from "./public-content";

// Service capability confirmed by the owner. Scope and scheduling are agreed directly.
const entries = [
  ["cctv-installation", "CCTV Camera Installation", "Installation and camera placement for residential and commercial properties.", "Camera positioning and mounting", "Site coverage and connection checks"],
  ["cctv-repair", "CCTV Camera Repair and Troubleshooting", "Diagnose camera faults, image problems and connection issues, with repair options assessed after inspection.", "Fault diagnosis and repair assessment", "Camera power and video signal checks"],
  ["cctv-maintenance", "CCTV Camera Maintenance", "Maintain camera condition, connections and recording performance through an agreed service scope.", "Camera cleaning and connection checks", "Recording and image quality review"],
  ["cctv-system-setup", "CCTV System Setup and Configuration", "Configure camera connections and system settings for a compatible CCTV installation.", "Device connection and settings", "System operation checks"],
  ["dvr-nvr-configuration", "DVR and NVR Configuration", "Set up compatible recorders, camera channels and recording preferences.", "Recorder and camera channel setup", "Recording schedules and playback checks"],
  ["cctv-recording-storage", "CCTV Recording and Storage Setup", "Review storage compatibility and configure recording schedules and retention settings for the selected system.", "Storage compatibility and recording settings", "Playback and storage status checks"],
  ["cctv-network-support", "CCTV Network and Connectivity Support", "Troubleshoot IP camera connectivity and review the local network used by the CCTV system.", "IP configuration and connection checks", "Local network troubleshooting"],
  ["cctv-remote-viewing", "Remote Viewing Setup", "Configure remote viewing on compatible devices with the system owner's authorization.", "Authorized account and device setup", "Connection and access checks"],
  ["cctv-camera-upgrades", "Camera Replacement and Upgrades", "Review existing system compatibility and replace or upgrade selected cameras.", "Existing camera and recorder compatibility", "Replacement and operation checks"],
  ["cctv-relocation", "Camera Relocation and Reinstallation", "Move and reinstall cameras after reviewing coverage, mounting and cable requirements.", "New position and coverage review", "Mounting and reconnection"],
  ["cctv-cabling", "CCTV Cabling Troubleshooting", "Inspect camera cabling and connectors to identify power, video or network faults.", "Cable and connector inspection", "Power and signal troubleshooting"],
  ["cctv-inspection", "CCTV System Inspection", "Inspect camera coverage, recording operation and visible system condition before recommending next steps.", "Camera coverage and recording review", "Observed issues and maintenance recommendations"],
] as const;

export const cctvServices: Service[] = entries.map(([slug, name, description, first, second]) => ({
  slug, name: text(name), description: text(description),
  scope: [text(first), text(second)], areas: ["security"],
  image: { src: `/images/services/${slug}.svg`, alt: text(`${name} concept illustration`), kind: "concept" },
  status: "published",
}));
