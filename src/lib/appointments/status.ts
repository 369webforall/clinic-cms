import type { Role } from "@prisma/client";

export const APPOINTMENT_STATUSES = [
  "REQUESTED",
  "SCHEDULED",
  "ARRIVED",
  "WAITING",
  "WITH_DOCTOR",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

const FRONT_DESK_ROLES: readonly Role[] = ["ADMIN", "FRONTDESK", "NURSE"];

const STATUS_TRANSITIONS: Partial<
  Record<AppointmentStatus, readonly AppointmentStatus[]>
> = {
  REQUESTED: ["CANCELLED"],
  SCHEDULED: ["ARRIVED", "NO_SHOW", "CANCELLED"],
  ARRIVED: ["WAITING", "WITH_DOCTOR"],
  WAITING: ["WITH_DOCTOR"],
  WITH_DOCTOR: ["COMPLETED"],
};

export function isAppointmentStatus(
  status: string
): status is AppointmentStatus {
  return APPOINTMENT_STATUSES.some((knownStatus) => knownStatus === status);
}

export function canTransitionAppointmentStatus(
  role: Role,
  currentStatus: string,
  nextStatus: AppointmentStatus
): boolean {
  if (
    !FRONT_DESK_ROLES.includes(role) ||
    !isAppointmentStatus(currentStatus)
  ) {
    return false;
  }

  return STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus) ?? false;
}
