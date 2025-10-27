class IncidentResponse {
  constructor() {
    this.incidentResponsePlans = {
      // Critical incidents requiring immediate response
      critical: {
        priority: 'critical',
        responseTime: 'immediate',
        escalation: ['devops_team', 'management', 'security_team'],
        communication: ['slack', 'email', 'sms'],
        actions: [
          'Assess impact and scope',
          'Isolate affected systems',
          'Implement emergency mitigation',
          'Notify stakeholders',
          'Begin root cause analysis',
          'Document incident details'
        ]
      },

      // High priority incidents
      high: {
        priority: 'high',
        responseTime: '< 1 hour',
        escalation: ['devops_team', 'development_team'],
        communication: ['slack', 'email'],
        actions: [
          'Assess impact and scope',
          'Implement mitigation measures',
          'Notify affected users if applicable',
          'Begin investigation',
          'Update stakeholders regularly'
        ]
      },

      // Medium priority incidents
      medium: {
        priority: 'medium',
        responseTime: '< 4 hours',
        escalation: ['development_team', 'support_team'],
        communication: ['slack', 'email'],
        actions: [
          'Assess impact and scope',
          'Implement mitigation measures',
          'Monitor situation',
          'Update stakeholders as needed'
        ]
      },

      // Low priority incidents
      low: {
        priority: 'low',
        responseTime: '< 24 hours',
        escalation: ['development_team'],
        communication: ['slack'],
        actions: [
          'Assess impact and scope',
          'Plan mitigation measures',
          'Implement fix during next maintenance window',
          'Monitor situation'
        ]
      }
    };

    this.activeIncidents = new Map();
    this.incidentHistory = [];
    this.maxHistorySize = 1000;

    this.escalationContacts = {
      devops_team: {
        primary: 'devops@company.com',
        secondary: '+1234567890',
        slack: '#devops-incidents'
      },
      management: {
        primary: 'management@company.com',
        secondary: '+1234567891',
        slack: '#management'
      },
      security_team: {
        primary: 'security@company.com',
        secondary: '+1234567892',
        slack: '#security-incidents'
      },
      development_team: {
        primary: 'dev@company.com',
        slack: '#development'
      },
      support_team: {
        primary: 'support@company.com',
        slack: '#support'
      }
    };
  }

  // Create a new incident
  createIncident(incidentData) {
    const {
      title,
      description,
      severity = 'medium',
      affectedSystems = [],
      detectedBy = 'monitoring_system',
      initialAssessment = {}
    } = incidentData;

    const incidentId = `INC-${Date.now()}-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;

    const incident = {
      id: incidentId,
      title,
      description,
      severity,
      status: 'investigating',
      priority: this.determinePriority(severity, affectedSystems),
      affectedSystems,
      detectedBy,
      initialAssessment,

      // Timeline
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
      resolvedAt: null,

      // Response tracking
      responsePlan: this.incidentResponsePlans[this.determinePriority(severity, affectedSystems)],
      assignedTo: null,
      escalatedTo: [],

      // Communication
      notificationsSent: [],
      stakeholderUpdates: [],

      // Resolution
      rootCause: null,
      resolution: null,
      lessonsLearned: null,

      // Impact assessment
      impact: {
        usersAffected: 0,
        systemsAffected: affectedSystems.length,
        businessImpact: 'unknown',
        duration: null
      },

      // Timeline of events
      timeline: [{
        timestamp: new Date().toISOString(),
        event: 'Incident created',
        details: `Incident detected by ${detectedBy}`,
        actor: 'system'
      }]
    };

    this.activeIncidents.set(incidentId, incident);

    // Trigger immediate response actions
    this.triggerInitialResponse(incident);

    console.log(`🚨 INCIDENT CREATED: ${incidentId} - ${title} (Severity: ${severity})`);

    return incident;
  }

  // Determine incident priority based on severity and affected systems
  determinePriority(severity, affectedSystems) {
    // Critical if high severity or critical systems affected
    if (severity === 'critical' ||
        affectedSystems.some(sys => ['database', 'authentication', 'payment'].includes(sys))) {
      return 'critical';
    }

    // High if medium severity with multiple systems affected
    if (severity === 'high' || (severity === 'medium' && affectedSystems.length > 2)) {
      return 'high';
    }

    // Medium for medium severity
    if (severity === 'medium') {
      return 'medium';
    }

    // Low for everything else
    return 'low';
  }

  // Trigger initial response actions
  async triggerInitialResponse(incident) {
    const plan = incident.responsePlan;

    // Send immediate notifications
    await this.sendInitialNotifications(incident);

    // Escalate if required
    if (plan.escalation && plan.escalation.length > 0) {
      await this.escalateIncident(incident, plan.escalation);
    }

    // Start automated mitigation if applicable
    await this.startAutomatedMitigation(incident);

    // Add timeline entry
    this.addTimelineEntry(incident.id, 'Initial response triggered', {
      notifications: incident.notificationsSent.length,
      escalations: incident.escalatedTo.length
    });
  }

  // Send initial notifications
  async sendInitialNotifications(incident) {
    const plan = incident.responsePlan;
    const notifications = [];

    try {
      // Send to escalation contacts
      for (const team of plan.escalation) {
        const contact = this.escalationContacts[team];
        if (contact) {
          const notification = {
            type: 'incident_alert',
            recipient: team,
            method: plan.communication,
            sentAt: new Date().toISOString(),
            content: this.generateIncidentAlert(incident, team)
          };

          // In a real implementation, this would send actual notifications
          console.log(`📢 NOTIFICATION SENT to ${team}: ${incident.title}`);

          notifications.push(notification);
        }
      }

      incident.notificationsSent = notifications;
      this.updateIncident(incident.id, { notificationsSent: notifications });

    } catch (error) {
      console.error('Failed to send initial notifications:', error);
    }
  }

  // Escalate incident
  async escalateIncident(incident, teams) {
    const escalations = [];

    for (const team of teams) {
      const escalation = {
        team,
        timestamp: new Date().toISOString(),
        notified: true
      };

      escalations.push(escalation);

      this.addTimelineEntry(incident.id, `Escalated to ${team}`, {
        team,
        timestamp: escalation.timestamp
      });
    }

    this.updateIncident(incident.id, { escalatedTo: escalations });
  }

  // Start automated mitigation
  async startAutomatedMitigation(incident) {
    // Implement automated mitigation based on incident type
    const mitigationActions = [];

    for (const system of incident.affectedSystems) {
      switch (system) {
        case 'database':
          mitigationActions.push('Database connection pool reset');
          break;
        case 'cache':
          mitigationActions.push('Cache invalidation initiated');
          break;
        case 'web_server':
          mitigationActions.push('Load balancer health check increased');
          break;
        default:
          mitigationActions.push(`Generic mitigation for ${system}`);
      }
    }

    if (mitigationActions.length > 0) {
      this.addTimelineEntry(incident.id, 'Automated mitigation started', {
        actions: mitigationActions
      });

      // In a real implementation, execute actual mitigation commands
      console.log(`🔧 AUTOMATED MITIGATION: ${mitigationActions.join(', ')}`);
    }
  }

  // Update incident status
  updateIncident(incidentId, updates) {
    const incident = this.activeIncidents.get(incidentId);
    if (!incident) {
      throw new Error(`Incident ${incidentId} not found`);
    }

    Object.assign(incident, updates);
    incident.lastUpdated = new Date().toISOString();

    this.activeIncidents.set(incidentId, incident);
  }

  // Add timeline entry
  addTimelineEntry(incidentId, event, details = {}, actor = 'system') {
    const incident = this.activeIncidents.get(incidentId);
    if (!incident) return;

    const timelineEntry = {
      timestamp: new Date().toISOString(),
      event,
      details,
      actor
    };

    incident.timeline.push(timelineEntry);
  }

  // Resolve incident
  resolveIncident(incidentId, resolutionData) {
    const incident = this.activeIncidents.get(incidentId);
    if (!incident) {
      throw new Error(`Incident ${incidentId} not found`);
    }

    const {
      rootCause,
      resolution,
      lessonsLearned,
      impactAssessment
    } = resolutionData;

    // Update incident
    incident.status = 'resolved';
    incident.resolvedAt = new Date().toISOString();
    incident.rootCause = rootCause;
    incident.resolution = resolution;
    incident.lessonsLearned = lessonsLearned;

    if (impactAssessment) {
      incident.impact = { ...incident.impact, ...impactAssessment };
    }

    // Calculate duration
    const created = new Date(incident.createdAt);
    const resolved = new Date(incident.resolvedAt);
    incident.impact.duration = Math.round((resolved - created) / 1000 / 60); // minutes

    // Add final timeline entry
    this.addTimelineEntry(incidentId, 'Incident resolved', {
      rootCause,
      resolution,
      duration: incident.impact.duration
    });

    // Send resolution notification
    this.sendResolutionNotification(incident);

    // Move to history
    this.incidentHistory.push(incident);
    this.activeIncidents.delete(incidentId);

    // Keep history size manageable
    if (this.incidentHistory.length > this.maxHistorySize) {
      this.incidentHistory.shift();
    }

    console.log(`✅ INCIDENT RESOLVED: ${incidentId} - Duration: ${incident.impact.duration} minutes`);

    return incident;
  }

  // Send resolution notification
  sendResolutionNotification(incident) {
    const notification = {
      type: 'incident_resolved',
      recipients: incident.escalatedTo.map(e => e.team),
      sentAt: new Date().toISOString(),
      content: this.generateResolutionAlert(incident)
    };

    console.log(`📢 RESOLUTION NOTIFICATION: ${incident.title} resolved`);
  }

  // Generate incident alert content
  generateIncidentAlert(incident, team) {
    return {
      subject: `🚨 ${incident.priority.toUpperCase()} INCIDENT: ${incident.title}`,
      body: `
INCIDENT DETAILS:
ID: ${incident.id}
Title: ${incident.title}
Description: ${incident.description}
Severity: ${incident.severity}
Priority: ${incident.priority}
Affected Systems: ${incident.affectedSystems.join(', ')}
Detected: ${incident.createdAt}

RESPONSE PLAN:
Response Time: ${incident.responsePlan.responseTime}
Escalation: ${incident.responsePlan.escalation.join(', ')}
Actions: ${incident.responsePlan.actions.join(', ')}

Please acknowledge and begin investigation.
      `,
      priority: incident.priority
    };
  }

  // Generate resolution alert content
  generateResolutionAlert(incident) {
    return {
      subject: `✅ INCIDENT RESOLVED: ${incident.title}`,
      body: `
INCIDENT RESOLUTION:
ID: ${incident.id}
Title: ${incident.title}
Status: RESOLVED
Duration: ${incident.impact.duration} minutes

ROOT CAUSE:
${incident.rootCause}

RESOLUTION:
${incident.resolution}

IMPACT:
- Users Affected: ${incident.impact.usersAffected}
- Systems Affected: ${incident.impact.systemsAffected}
- Business Impact: ${incident.impact.businessImpact}

LESSONS LEARNED:
${incident.lessonsLearned || 'To be documented in post-mortem'}
      `
    };
  }

  // Get incident status
  getIncidentStatus(incidentId = null) {
    if (incidentId) {
      return this.activeIncidents.get(incidentId) || null;
    }

    return {
      activeIncidents: Array.from(this.activeIncidents.values()),
      totalActive: this.activeIncidents.size,
      recentHistory: this.incidentHistory.slice(-10),
      responsePlans: this.incidentResponsePlans,
      escalationContacts: this.escalationContacts,
      timestamp: new Date().toISOString()
    };
  }

  // Get incident statistics
  getIncidentStatistics(timeRange = 30) { // days
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - timeRange);

    const relevantIncidents = this.incidentHistory.filter(
      incident => new Date(incident.createdAt) > cutoffDate
    );

    const stats = {
      period: `${timeRange} days`,
      totalIncidents: relevantIncidents.length,
      bySeverity: {
        critical: relevantIncidents.filter(i => i.severity === 'critical').length,
        high: relevantIncidents.filter(i => i.severity === 'high').length,
        medium: relevantIncidents.filter(i => i.severity === 'medium').length,
        low: relevantIncidents.filter(i => i.severity === 'low').length
      },
      byPriority: {
        critical: relevantIncidents.filter(i => i.priority === 'critical').length,
        high: relevantIncidents.filter(i => i.priority === 'high').length,
        medium: relevantIncidents.filter(i => i.priority === 'medium').length,
        low: relevantIncidents.filter(i => i.priority === 'low').length
      },
      averageResolutionTime: this.calculateAverageResolutionTime(relevantIncidents),
      mostAffectedSystems: this.getMostAffectedSystems(relevantIncidents),
      generatedAt: new Date().toISOString()
    };

    return stats;
  }

  calculateAverageResolutionTime(incidents) {
    const resolvedIncidents = incidents.filter(i => i.status === 'resolved' && i.impact.duration);

    if (resolvedIncidents.length === 0) return 0;

    const totalDuration = resolvedIncidents.reduce((sum, incident) => sum + incident.impact.duration, 0);
    return Math.round(totalDuration / resolvedIncidents.length);
  }

  getMostAffectedSystems(incidents) {
    const systemCount = {};

    incidents.forEach(incident => {
      incident.affectedSystems.forEach(system => {
        systemCount[system] = (systemCount[system] || 0) + 1;
      });
    });

    return Object.entries(systemCount)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([system, count]) => ({ system, incidents: count }));
  }

  // Emergency stop - for critical situations
  emergencyStop(reason, initiatedBy = 'system') {
    console.log(`🚨 EMERGENCY STOP INITIATED: ${reason} (by ${initiatedBy})`);

    // Create emergency incident
    const emergencyIncident = this.createIncident({
      title: 'Emergency System Stop',
      description: `Emergency stop initiated: ${reason}`,
      severity: 'critical',
      affectedSystems: ['all'],
      detectedBy: initiatedBy,
      initialAssessment: {
        emergency: true,
        reason,
        initiatedBy
      }
    });

    // In a real implementation, this would execute emergency shutdown procedures
    // For now, just log and return incident
    this.addTimelineEntry(emergencyIncident.id, 'Emergency stop executed', {
      reason,
      initiatedBy,
      timestamp: new Date().toISOString()
    });

    return emergencyIncident;
  }
}

module.exports = new IncidentResponse();