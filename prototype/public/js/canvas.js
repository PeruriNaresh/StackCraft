/**
 * STACKCRAFT ENTERPRISE - INTERACTIVE ARCHITECTURE CANVAS ENGINE
 * Pure HTML5 Canvas Implementation (Zero external library dependencies)
 */

class ArchitectureCanvas {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.nodes = [];
    this.edges = [];
    this.selectedNode = null;
    this.connectingNode = null;
    this.draggingNode = null;
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.selectedProtocol = 'HTTPS_REST';

    this.initCanvasSize();
    this.bindEvents();
    this.render();
  }

  initCanvasSize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
    window.addEventListener('resize', () => {
      const r = this.canvas.parentElement.getBoundingClientRect();
      this.canvas.width = r.width;
      this.canvas.height = r.height;
      this.render();
    });
  }

  addNode(type, label, x, y) {
    const colors = {
      CLIENT_ANGULAR: '#3b82f6',
      API_GATEWAY: '#8b5cf6',
      AUTH_KEYCLOAK: '#14b8a6',
      CERT_SERVICE: '#10b981',
      CACHE_REDIS: '#ef4444',
      QUEUE_KAFKA: '#f59e0b',
      PDF_WORKER: '#6366f1',
      DATABASE_POSTGRES: '#f97316',
      MONITORING_PROMETHEUS: '#ec4899'
    };

    const node = {
      id: 'node_' + Math.random().toString(36).substr(2, 9),
      type: type,
      label: label,
      x: x || 100 + Math.random() * 200,
      y: y || 100 + Math.random() * 200,
      width: 140,
      height: 60,
      color: colors[type] || '#6b7280'
    };
    this.nodes.push(node);
    this.render();
    return node;
  }

  addEdge(sourceId, targetId, protocol) {
    if (sourceId === targetId) return;
    const exists = this.edges.find(e => e.source === sourceId && e.target === targetId);
    if (!exists) {
      this.edges.push({
        id: 'edge_' + Math.random().toString(36).substr(2, 9),
        source: sourceId,
        target: targetId,
        protocol: protocol || this.selectedProtocol
      });
      this.render();
    }
  }

  removeSelected() {
    if (this.selectedNode) {
      this.edges = this.edges.filter(e => e.source !== this.selectedNode.id && e.target !== this.selectedNode.id);
      this.nodes = this.nodes.filter(n => n.id !== this.selectedNode.id);
      this.selectedNode = null;
      this.render();
    }
  }

  clear() {
    this.nodes = [];
    this.edges = [];
    this.selectedNode = null;
    this.connectingNode = null;
    this.render();
  }

  getNodeAt(x, y) {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const n = this.nodes[i];
      if (x >= n.x && x <= n.x + n.width && y >= n.y && y <= n.y + n.height) {
        return n;
      }
    }
    return null;
  }

  bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const node = this.getNodeAt(x, y);

      if (e.shiftKey && node) {
        // Shift + Click to draw connectors
        if (!this.connectingNode) {
          this.connectingNode = node;
        } else {
          this.addEdge(this.connectingNode.id, node.id, this.selectedProtocol);
          this.connectingNode = null;
        }
        this.render();
        return;
      }

      if (node) {
        this.selectedNode = node;
        this.draggingNode = node;
        this.dragOffsetX = x - node.x;
        this.dragOffsetY = y - node.y;
      } else {
        this.selectedNode = null;
        this.connectingNode = null;
      }
      this.render();
    });

    this.canvas.addEventListener('mousemove', (e) => {
      if (this.draggingNode) {
        const rect = this.canvas.getBoundingClientRect();
        this.draggingNode.x = e.clientX - rect.left - this.dragOffsetX;
        this.draggingNode.y = e.clientY - rect.top - this.dragOffsetY;
        this.render();
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggingNode = null;
    });

    // Handle drag-and-drop from outside palette
    this.canvas.addEventListener('dragover', (e) => e.preventDefault());
    this.canvas.addEventListener('drop', (e) => {
      e.preventDefault();
      const type = e.dataTransfer.getData('componentType');
      const label = e.dataTransfer.getData('componentLabel');
      if (type && label) {
        const rect = this.canvas.getBoundingClientRect();
        this.addNode(type, label, e.clientX - rect.left - 70, e.clientY - rect.top - 30);
      }
    });
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw grid
    this.ctx.strokeStyle = '#222730';
    this.ctx.lineWidth = 1;
    for (let x = 0; x < this.canvas.width; x += 30) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.canvas.height);
      this.ctx.stroke();
    }
    for (let y = 0; y < this.canvas.height; y += 30) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.canvas.width, y);
      this.ctx.stroke();
    }

    // Draw Edges with arrowheads
    this.edges.forEach(edge => {
      const src = this.nodes.find(n => n.id === edge.source);
      const tgt = this.nodes.find(n => n.id === edge.target);
      if (!src || !tgt) return;

      const x1 = src.x + src.width / 2;
      const y1 = src.y + src.height / 2;
      const x2 = tgt.x + tgt.width / 2;
      const y2 = tgt.y + tgt.height / 2;

      this.ctx.strokeStyle = '#3b82f6';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(x1, y1);
      this.ctx.lineTo(x2, y2);
      this.ctx.stroke();

      // Draw arrowhead
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = 12;
      const arrowX = x2 - Math.cos(angle) * (tgt.width / 2);
      const arrowY = y2 - Math.sin(angle) * (tgt.height / 2);

      this.ctx.fillStyle = '#3b82f6';
      this.ctx.beginPath();
      this.ctx.moveTo(arrowX, arrowY);
      this.ctx.lineTo(arrowX - headLen * Math.cos(angle - Math.PI / 6), arrowY - headLen * Math.sin(angle - Math.PI / 6));
      this.ctx.lineTo(arrowX - headLen * Math.cos(angle + Math.PI / 6), arrowY - headLen * Math.sin(angle + Math.PI / 6));
      this.ctx.closePath();
      this.ctx.fill();

      // Label protocol
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      this.ctx.fillStyle = '#121418';
      this.ctx.fillRect(midX - 35, midY - 9, 70, 18);
      this.ctx.strokeStyle = '#343c4a';
      this.ctx.strokeRect(midX - 35, midY - 9, 70, 18);
      this.ctx.fillStyle = '#9ca3af';
      this.ctx.font = '10px monospace';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(edge.protocol, midX, midY);
    });

    // Draw Nodes
    this.nodes.forEach(node => {
      const isSelected = this.selectedNode && this.selectedNode.id === node.id;
      const isConnecting = this.connectingNode && this.connectingNode.id === node.id;

      // Node background & shadow
      this.ctx.fillStyle = '#1f242d';
      this.ctx.strokeStyle = isSelected ? '#3b82f6' : (isConnecting ? '#f59e0b' : '#343c4a');
      this.ctx.lineWidth = isSelected || isConnecting ? 3 : 1;

      // Rounded rect
      const radius = 6;
      this.ctx.beginPath();
      this.ctx.roundRect(node.x, node.y, node.width, node.height, radius);
      this.ctx.fill();
      this.ctx.stroke();

      // Header color indicator
      this.ctx.fillStyle = node.color;
      this.ctx.beginPath();
      this.ctx.roundRect(node.x, node.y, node.width, 6, [radius, radius, 0, 0]);
      this.ctx.fill();

      // Label text
      this.ctx.fillStyle = '#f3f4f6';
      this.ctx.font = 'bold 11px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText(node.label, node.x + node.width / 2, node.y + 24);

      // Type subtext
      this.ctx.fillStyle = '#9ca3af';
      this.ctx.font = '9px monospace';
      this.ctx.fillText(node.type, node.x + node.width / 2, node.y + 42);
    });
  }

  exportTopology() {
    return {
      nodes: this.nodes.map(n => ({ id: n.id, type: n.type, label: n.label, x: n.x, y: n.y })),
      edges: this.edges.map(e => ({ source: e.source, target: e.target, protocol: e.protocol }))
    };
  }
}

window.ArchitectureCanvas = ArchitectureCanvas;

