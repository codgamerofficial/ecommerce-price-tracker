const os = require('os');
const fs = require('fs').promises;
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);

class InfrastructureMonitor {
  constructor() {
    this.metrics = {
      system: {},
      network: {},
      disk: {},
      processes: {},
      containers: {}
    };
    this.alertThresholds = {
      cpu: 85, // 85% CPU usage
      memory: 90, // 90% memory usage
      disk: 90, // 90% disk usage
      networkErrors: 10 // 10+ network errors per minute
    };
    this.monitoringInterval = 60000; // 1 minute
    this.startMonitoring();
  }

  async collectSystemMetrics() {
    try {
      // CPU metrics
      const cpus = os.cpus();
      const totalIdle = cpus.reduce((acc, cpu) => acc + cpu.times.idle, 0);
      const totalTick = cpus.reduce((acc, cpu) => acc + Object.values(cpu.times).reduce((a, b) => a + b), 0);
      const idle = totalIdle / cpus.length;
      const total = totalTick / cpus.length;
      const cpuUsage = 100 - ~~(100 * idle / total);

      this.metrics.system.cpu = {
        usage: cpuUsage,
        cores: cpus.length,
        model: cpus[0].model,
        speed: cpus[0].speed,
        loadAverage: os.loadavg()
      };

      // Memory metrics
      const totalMemory = os.totalmem();
      const freeMemory = os.freemem();
      const usedMemory = totalMemory - freeMemory;
      const memoryUsage = (usedMemory / totalMemory) * 100;

      this.metrics.system.memory = {
        total: totalMemory,
        free: freeMemory,
        used: usedMemory,
        usage: memoryUsage,
        totalGB: (totalMemory / (1024 ** 3)).toFixed(2),
        freeGB: (freeMemory / (1024 ** 3)).toFixed(2),
        usedGB: (usedMemory / (1024 ** 3)).toFixed(2)
      };

      // System info
      this.metrics.system.info = {
        platform: os.platform(),
        arch: os.arch(),
        release: os.release(),
        hostname: os.hostname(),
        uptime: os.uptime()
      };

    } catch (error) {
      console.error('Failed to collect system metrics:', error);
    }
  }

  async collectNetworkMetrics() {
    try {
      const networkInterfaces = os.networkInterfaces();

      this.metrics.network.interfaces = Object.entries(networkInterfaces).map(([name, interfaces]) => ({
        name,
        addresses: interfaces.map(iface => ({
          address: iface.address,
          netmask: iface.netmask,
          family: iface.family,
          mac: iface.mac,
          internal: iface.internal
        }))
      }));

      // Network stats (simplified - in production, use system-specific APIs)
      this.metrics.network.stats = {
        timestamp: Date.now(),
        // These would be populated by system monitoring tools in production
        bytesReceived: 0,
        bytesSent: 0,
        packetsReceived: 0,
        packetsSent: 0,
        errors: 0
      };

    } catch (error) {
      console.error('Failed to collect network metrics:', error);
    }
  }

  async collectDiskMetrics() {
    try {
      // Use system commands to get disk usage
      const { stdout } = await execAsync('wmic logicaldisk get size,freespace,caption');
      const lines = stdout.trim().split('\n').slice(1);

      this.metrics.disk.drives = lines.map(line => {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 3) {
          const [caption, freeSpace, totalSize] = parts;
          const free = parseInt(freeSpace) || 0;
          const total = parseInt(totalSize) || 0;
          const used = total - free;
          const usage = total > 0 ? (used / total) * 100 : 0;

          return {
            drive: caption,
            total: total,
            free: free,
            used: used,
            usage: usage,
            totalGB: (total / (1024 ** 3)).toFixed(2),
            freeGB: (free / (1024 ** 3)).toFixed(2),
            usedGB: (used / (1024 ** 3)).toFixed(2)
          };
        }
        return null;
      }).filter(Boolean);

    } catch (error) {
      console.error('Failed to collect disk metrics:', error);
      // Fallback for systems without wmic
      this.metrics.disk.drives = [{
        drive: 'C:',
        total: 0,
        free: 0,
        used: 0,
        usage: 0,
        error: 'Unable to collect disk metrics'
      }];
    }
  }

  async collectProcessMetrics() {
    try {
      // Get process information
      const { stdout } = await execAsync('tasklist /FO CSV /NH');
      const lines = stdout.trim().split('\n');

      this.metrics.processes.list = lines.slice(0, 20).map(line => { // Limit to top 20
        const parts = line.split('","').map(p => p.replace(/"/g, ''));
        if (parts.length >= 5) {
          return {
            name: parts[0],
            pid: parseInt(parts[1]) || 0,
            session: parts[2],
            sessionNumber: parseInt(parts[3]) || 0,
            memoryUsage: parts[4]
          };
        }
        return null;
      }).filter(Boolean);

      // System process counts
      this.metrics.processes.count = this.metrics.processes.list.length;
      this.metrics.processes.totalMemoryUsage = this.metrics.processes.list.reduce((sum, proc) => {
        const memMatch = proc.memoryUsage.match(/(\d+(?:,\d+)*)/);
        return sum + (memMatch ? parseInt(memMatch[1].replace(/,/g, '')) : 0);
      }, 0);

    } catch (error) {
      console.error('Failed to collect process metrics:', error);
      this.metrics.processes = {
        list: [],
        count: 0,
        totalMemoryUsage: 0,
        error: 'Unable to collect process metrics'
      };
    }
  }

  async collectContainerMetrics() {
    try {
      // Check if Docker is available and get container stats
      const { stdout } = await execAsync('docker ps --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"');
      const lines = stdout.trim().split('\n').slice(1); // Skip header

      this.metrics.containers.list = lines.map(line => {
        const parts = line.split('\t');
        if (parts.length >= 3) {
          return {
            name: parts[0],
            status: parts[1],
            ports: parts[2]
          };
        }
        return null;
      }).filter(Boolean);

      this.metrics.containers.count = this.metrics.containers.list.length;
      this.metrics.containers.running = this.metrics.containers.list.filter(c => c.status.includes('Up')).length;

    } catch (error) {
      // Docker not available or not running
      this.metrics.containers = {
        list: [],
        count: 0,
        running: 0,
        docker_available: false
      };
    }
  }

  async collectAllMetrics() {
    await Promise.all([
      this.collectSystemMetrics(),
      this.collectNetworkMetrics(),
      this.collectDiskMetrics(),
      this.collectProcessMetrics(),
      this.collectContainerMetrics()
    ]);

    this.metrics.timestamp = Date.now();
    return this.metrics;
  }

  checkThresholds() {
    const alerts = [];

    // CPU threshold check
    if (this.metrics.system.cpu?.usage > this.alertThresholds.cpu) {
      alerts.push({
        type: 'high_cpu_usage',
        severity: 'warning',
        message: `CPU usage is ${this.metrics.system.cpu.usage.toFixed(1)}%, above threshold of ${this.alertThresholds.cpu}%`,
        metric: 'cpu',
        value: this.metrics.system.cpu.usage,
        threshold: this.alertThresholds.cpu
      });
    }

    // Memory threshold check
    if (this.metrics.system.memory?.usage > this.alertThresholds.memory) {
      alerts.push({
        type: 'high_memory_usage',
        severity: 'warning',
        message: `Memory usage is ${this.metrics.system.memory.usage.toFixed(1)}%, above threshold of ${this.alertThresholds.memory}%`,
        metric: 'memory',
        value: this.metrics.system.memory.usage,
        threshold: this.alertThresholds.memory
      });
    }

    // Disk threshold check
    this.metrics.disk.drives?.forEach(drive => {
      if (drive.usage > this.alertThresholds.disk) {
        alerts.push({
          type: 'high_disk_usage',
          severity: 'warning',
          message: `Disk ${drive.drive} usage is ${drive.usage.toFixed(1)}%, above threshold of ${this.alertThresholds.disk}%`,
          metric: 'disk',
          drive: drive.drive,
          value: drive.usage,
          threshold: this.alertThresholds.disk
        });
      }
    });

    return alerts;
  }

  getMetricsSummary() {
    return {
      timestamp: this.metrics.timestamp,
      system: {
        cpu: this.metrics.system.cpu,
        memory: this.metrics.system.memory,
        info: this.metrics.system.info
      },
      disk: {
        drives: this.metrics.disk.drives,
        totalDrives: this.metrics.disk.drives?.length || 0
      },
      network: {
        interfaces: this.metrics.network.interfaces?.length || 0,
        stats: this.metrics.network.stats
      },
      processes: {
        count: this.metrics.processes.count,
        totalMemoryUsage: this.metrics.processes.totalMemoryUsage
      },
      containers: {
        count: this.metrics.containers.count,
        running: this.metrics.containers.running
      },
      alerts: this.checkThresholds()
    };
  }

  async getDetailedMetrics() {
    await this.collectAllMetrics();
    return {
      ...this.metrics,
      summary: this.getMetricsSummary(),
      alerts: this.checkThresholds()
    };
  }

  startMonitoring() {
    setInterval(async () => {
      try {
        await this.collectAllMetrics();
        const alerts = this.checkThresholds();

        // Log alerts (in production, these would trigger actual alerts)
        alerts.forEach(alert => {
          console.warn(`Infrastructure Alert: ${alert.message}`);
        });

      } catch (error) {
        console.error('Infrastructure monitoring error:', error);
      }
    }, this.monitoringInterval);
  }
}

module.exports = new InfrastructureMonitor();