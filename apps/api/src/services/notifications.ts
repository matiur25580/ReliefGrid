import { randomUUID } from "node:crypto";
import { Membership } from "../models/Membership.js";
import { Notification, type NotificationCategory, type NotificationType } from "../models/Notification.js";
import { logger } from "../config/logger.js";

type NotificationInput = {
  organizationId: string;
  actorMembershipId: string;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  message: string;
  resourceType: "incident" | "aid_request";
  resourceId: string;
};

export async function publishOrganizationNotification(input: NotificationInput) {
  try {
    const members = await Membership.find({
      organizationId: input.organizationId,
      status: "active",
      _id: { $ne: input.actorMembershipId },
    }).select("_id notificationPreferences").lean();
    const recipients = members.filter(member => {
      const preferences = member.notificationPreferences as Record<string, boolean> | undefined;
      return preferences?.inApp !== false && preferences?.[input.category] !== false;
    });
    if (!recipients.length) return;
    const eventId = randomUUID();
    await Notification.insertMany(recipients.map(member => ({
      eventId,
      organizationId: input.organizationId,
      recipientMembershipId: member._id,
      actorMembershipId: input.actorMembershipId,
      type: input.type,
      category: input.category,
      title: input.title,
      message: input.message,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      createdAt: new Date(),
    })), { ordered: false });
  } catch (error) {
    logger.warn({ error, type: input.type, organizationId: input.organizationId }, "notification fan-out failed; primary operation remains committed");
  }
}
