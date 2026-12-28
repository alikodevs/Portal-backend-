import crypto from 'crypto';

/**
 * Service to generate secure video consultation rooms and calendar invitations
 */
export class MeetingService {
  /**
   * Generates a video room link for a consultation
   * @param {Object} params
   * @param {string} params.referenceNumber
   * @param {string} params.tenantId
   * @param {string} [params.type='VIDEO']
   * @returns {Promise<{ meetingLink: string, calendarEventId?: string }>}
   */
  static async provisionMeetingRoom({ referenceNumber, tenantId, type = 'VIDEO' }) {
    if (type !== 'VIDEO') {
      return { meetingLink: null, calendarEventId: null };
    }

    // Clean reference number for safe URL path
    const safeRef = (referenceNumber || `CONS-${Date.now()}`)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-');
    const tenantPrefix = (tenantId || 'firm').substring(0, 8);
    const roomHash = crypto.randomBytes(4).toString('hex');

    // Secure video room URL
    const meetingLink = `https://meet.jit.si/practiceportal-${tenantPrefix}-${safeRef}-${roomHash}`;
    const calendarEventId = `evt_${safeRef}_${roomHash}`;

    return {
      meetingLink,
      calendarEventId,
    };
  }

  /**
   * Generates a Google Calendar "Add to Calendar" URL
   */
  static generateGoogleCalendarLink({ title, description, location, startTime, endTime }) {
    const startIso = new Date(startTime).toISOString().replace(/-|:|\.\d\d\d/g, '');
    const endIso = new Date(endTime).toISOString().replace(/-|:|\.\d\d\d/g, '');
    const encodedTitle = encodeURIComponent(title || 'Legal Consultation');
    const encodedDesc = encodeURIComponent(description || '');
    const encodedLoc = encodeURIComponent(location || '');

    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodedTitle}&dates=${startIso}/${endIso}&details=${encodedDesc}&location=${encodedLoc}`;
  }
}

export default MeetingService;

