import { prisma } from "../../database/index.js";
import { resolveUserPermissions } from "../user/user.constants.js";
import { emitOrgSync } from "../realtime/realtime.service.js";

export type StaffDutyEvent = "ONLINE" | "OFFLINE" | "BREAK_START" | "BREAK_END" | "VACATION";

function formatRoleLabel(role: string): string {
  switch (role) {
    case "SALES_STAFF":
      return "Sales Staff";
    case "ACCOUNTANT":
      return "Accountant";
    case "ADMIN":
      return "Admin";
    default:
      return "Operations Staff";
  }
}

/**
 * Broadcasts a staff duty-status notification (`STAFF_STATUS`) strictly to active
 * organization members whose role or custom permissions grant access to the
 * Staff Management (`staff`) module.
 */
export async function notifyStaffStatusChange(params: {
  staffUserId: string;
  event: StaffDutyEvent;
  actorUserId?: string;
}): Promise<void> {
  try {
    const staffUser = await prisma.user.findUnique({
      where: { id: params.staffUserId },
      select: {
        id: true,
        fullName: true,
        username: true,
        role: true,
        department: true,
        organisationId: true,
        organisation: {
          select: {
            enabledModules: true,
          },
        },
      },
    });

    if (!staffUser?.organisationId) return;

    const trackedRoles = new Set(["STAFF", "SALES_STAFF", "ACCOUNTANT", "ADMIN"]);
    if (!trackedRoles.has(staffUser.role)) return;

    const staffName = staffUser.fullName || staffUser.username;
    const roleLabel = formatRoleLabel(staffUser.role);
    const deptLabel = staffUser.department ? ` (${staffUser.department})` : "";
    const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    let title: string;
    let message: string;

    switch (params.event) {
      case "ONLINE":
        title = `Staff Online: ${staffName}`;
        message = `${staffName} (${roleLabel}${deptLabel}) is now Online and Available to Work at ${timeStr}.`;
        break;
      case "OFFLINE":
        title = `Staff Offline: ${staffName}`;
        message = `${staffName} (${roleLabel}${deptLabel}) went Offline at ${timeStr}. Currently away from duty.`;
        break;
      case "BREAK_START":
        title = `Staff On Break: ${staffName}`;
        message = `${staffName} (${roleLabel}${deptLabel}) started a break at ${timeStr}. Task timer is paused.`;
        break;
      case "BREAK_END":
        title = `Staff Back Online: ${staffName}`;
        message = `${staffName} (${roleLabel}${deptLabel}) ended their break at ${timeStr} and resumed duty.`;
        break;
      case "VACATION":
        title = `Staff On Vacation: ${staffName}`;
        message = `${staffName} (${roleLabel}${deptLabel}) switched status to On Vacation at ${timeStr}. Unavailable for assignments.`;
        break;
    }

    const orgUsers = await prisma.user.findMany({
      where: {
        organisationId: staffUser.organisationId,
        status: "ACTIVE",
      },
      select: {
        id: true,
        role: true,
        customPermissions: true,
      },
    });

    const enabledModules = staffUser.organisation?.enabledModules;
    const excludeId = params.actorUserId || staffUser.id;

    const recipientIds = orgUsers
      .filter((u) => {
        if (u.id === excludeId) return false;
        if (u.role === "SUPER_ADMIN" || u.role === "ADMIN") return true;
        const perms = resolveUserPermissions(u.role, u.customPermissions, enabledModules);
        return (perms.staff?.length ?? 0) > 0;
      })
      .map((u) => u.id);

    if (recipientIds.length === 0) return;

    await prisma.systemNotification.createMany({
      data: recipientIds.map((recipientUserId) => ({
        title,
        message,
        type: "STAFF_STATUS",
        referenceId: staffUser.id,
        recipientUserId,
        recipientRole: null,
        organisationId: staffUser.organisationId,
      })),
    });

    await emitOrgSync(staffUser.organisationId, ["notifications", "staff_management"]);
  } catch (err) {
    console.warn("[StaffStatusNotifier] Failed to notify staff management users:", err);
  }
}
