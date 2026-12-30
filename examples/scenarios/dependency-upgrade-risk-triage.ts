/**
 * 依赖升级风险排查（G2Plot v3 复合场景）
 * 场景：维护者在依赖清理或漏洞响应时，结合升级跨度、破坏性变更、测试覆盖率与安全通告排序升级优先级
 * 要点：自包含数据、单源派生指标、固定 [0, 100] 横向条形图刻度、复用 Chart 实例切换筛选、提供 destroy() 清理
 */
import { Chart } from '@antv/g2';

type BumpType = 'patch' | 'minor' | 'major';
type EcosystemLayer = 'runtime' | 'build' | 'test' | 'util';
type RiskLevel = '高风险' | '中风险' | '低风险';
type FilterMode = 'all' | 'high' | 'batch';

type RawPackage = {
  pkg: string;
  ecosystem: EcosystemLayer;
  from: string;
  to: string;
  bump: BumpType;
  affectedModules: number;
  breakingChanges: number;
  testCoverage: number;
  hasSecurityAdvisory: boolean;
};

type EnrichedPackage = RawPackage & {
  riskScore: number;
  level: RiskLevel;
  batchSafe: boolean;
};

const BUMP_BASE: Record<BumpType, number> = {
  patch: 10,
  minor: 25,
  major: 60,
};

const LEVEL_COLORS: Record<RiskLevel, string> = {
  高风险: '#D93026',
  中风险: '#F59E0B',
  低风险: '#1F9D55',
};

const rawPackages: RawPackage[] = [
  {
    pkg: 'http-router',
    ecosystem: 'runtime',
    from: '3.4.2',
    to: '4.0.0',
    bump: 'major',
    affectedModules: 9,
    breakingChanges: 2,
    testCoverage: 64,
    hasSecurityAdvisory: true,
  },
  {
    pkg: 'auth-sdk',
    ecosystem: 'runtime',
    from: '2.1.0',
    to: '3.0.0',
    bump: 'major',
    affectedModules: 6,
    breakingChanges: 1,
    testCoverage: 72,
    hasSecurityAdvisory: true,
  },
  {
    pkg: 'bundler-core',
    ecosystem: 'build',
    from: '5.12.0',
    to: '6.0.0',
    bump: 'major',
    affectedModules: 7,
    breakingChanges: 2,
    testCoverage: 58,
    hasSecurityAdvisory: false,
  },
  {
    pkg: 'orm-driver',
    ecosystem: 'runtime',
    from: '4.8.1',
    to: '4.9.0',
    bump: 'minor',
    affectedModules: 5,
    breakingChanges: 0,
    testCoverage: 76,
    hasSecurityAdvisory: true,
  },
  {
    pkg: 'schema-check',
    ecosystem: 'util',
    from: '1.9.3',
    to: '2.0.0',
    bump: 'major',
    affectedModules: 4,
    breakingChanges: 1,
    testCoverage: 84,
    hasSecurityAdvisory: false,
  },
  {
    pkg: 'date-format',
    ecosystem: 'util',
    from: '2.30.0',
    to: '2.31.2',
    bump: 'minor',
    affectedModules: 6,
    breakingChanges: 0,
    testCoverage: 92,
    hasSecurityAdvisory: false,
  },
  {
    pkg: 'test-runner',
    ecosystem: 'test',
    from: '1.6.0',
    to: '1.6.4',
    bump: 'patch',
    affectedModules: 3,
    breakingChanges: 0,
    testCoverage: 88,
    hasSecurityAdvisory: false,
  },
  {
    pkg: 'cli-colors',
    ecosystem: 'util',
    from: '4.1.0',
    to: '4.1.1',
    bump: 'patch',
    affectedModules: 2,
    breakingChanges: 0,
    testCoverage: 95,
    hasSecurityAdvisory: false,
  },
];

function enrichPackages(items: RawPackage[]): EnrichedPackage[] {
  return items
    .map((item) => {
      const advisoryBonus = item.hasSecurityAdvisory ? 20 : 0;
      const coveragePenalty = Math.round((100 - item.testCoverage) * 0.25);
      const rawScore =
        BUMP_BASE[item.bump] +
        item.affectedModules * 3 +
        item.breakingChanges * 12 +
        advisoryBonus +
        coveragePenalty;
      const riskScore = Math.min(100, rawScore);
      const level: RiskLevel = riskScore >= 70 ? '高风险' : riskScore >= 40 ? '中风险' : '低风险';
      const batchSafe = level === '低风险' && (item.bump === 'patch' || item.bump === 'minor');
      return { ...item, riskScore, level, batchSafe };
    })
    .sort((a, b) => b.riskScore - a.riskScore);
}

function filterPackages(items: EnrichedPackage[], mode: FilterMode): EnrichedPackage[] {
  if (mode === 'high') return items.filter((item) => item.level === '高风险');
  if (mode === 'batch') return items.filter((item) => item.batchSafe);
  return items;
}

export function mountDependencyUpgradeTriage(containerId = 'container') {
  const root = document.getElementById(containerId);
  if (!root) throw new Error(`Missing container #${containerId}`);

  const allItems = enrichPackages(rawPackages);
  const totalCount = allItems.length;
  const highRiskCount = allItems.filter((item) => item.level === '高风险').length;
  const batchSafeCount = allItems.filter((item) => item.batchSafe).length;
  const totalAffectedRefs = allItems.reduce((sum, item) => sum + item.affectedModules, 0);

  const wrapper = document.createElement('section');
  wrapper.style.cssText =
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1F2937; max-width: 960px; margin: 0 auto; padding: 16px;';

  const heading = document.createElement('h2');
  heading.textContent = '依赖升级风险排查';
  heading.style.cssText = 'margin: 0 0 12px; font-size: 20px;';
  wrapper.appendChild(heading);

  const kpiGrid = document.createElement('div');
  kpiGrid.style.cssText =
    'display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 16px;';
  const kpis: Array<[string, string]> = [
    ['待升级依赖', `${totalCount} 个`],
    ['高风险（≥70 分）', `${highRiskCount} 个`],
    ['可批量升级', `${batchSafeCount} 个`],
    ['累计影响模块次', `${totalAffectedRefs} 次`],
  ];
  for (const [label, value] of kpis) {
    const card = document.createElement('div');
    card.style.cssText =
      'padding: 12px 14px; border: 1px solid #E5E7EB; border-radius: 8px; background: #F9FAFB;';
    card.innerHTML = `<div style="font-size:12px;color:#6B7280;margin-bottom:4px;">${label}</div><div style="font-size:20px;font-weight:600;">${value}</div>`;
    kpiGrid.appendChild(card);
  }
  wrapper.appendChild(kpiGrid);

  const toolbar = document.createElement('div');
  toolbar.style.cssText = 'display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;';
  const filterLabels: Array<[FilterMode, string]> = [
    ['all', '全部'],
    ['high', '高风险'],
    ['batch', '可批量升级'],
  ];
  const buttons = new Map<FilterMode, HTMLButtonElement>();
  const statusNote = document.createElement('span');
  statusNote.style.cssText = 'font-size: 12px; color: #6B7280; margin-left: auto;';

  const chartHost = document.createElement('div');
  chartHost.style.cssText = 'height: 320px; width: 100%; margin-bottom: 16px;';

  const tableHost = document.createElement('div');
  tableHost.style.cssText = 'overflow-x: auto;';

  wrapper.appendChild(toolbar);
  wrapper.appendChild(chartHost);
  wrapper.appendChild(tableHost);
  root.appendChild(wrapper);

  const chart = new Chart({
    container: chartHost,
    autoFit: true,
  });

  chart.options({
    type: 'interval',
    data: allItems,
    coordinate: { transform: [{ type: 'transpose' }] },
    encode: { x: 'pkg', y: 'riskScore', color: 'level' },
    scale: {
      y: { domain: [0, 100], nice: false },
      color: {
        domain: ['高风险', '中风险', '低风险'],
        range: [LEVEL_COLORS['高风险'], LEVEL_COLORS['中风险'], LEVEL_COLORS['低风险']],
      },
    },
    axis: {
      x: { title: false },
      y: { title: '升级风险分（0–100）' },
    },
    labels: [
      {
        text: 'riskScore',
        position: 'right',
        style: { dx: 6, fontSize: 11, fill: '#374151' },
      },
    ],
    tooltip: {
      title: 'pkg',
      items: [
        { field: 'riskScore', name: '风险分' },
        { field: 'level', name: '等级' },
        { field: 'affectedModules', name: '影响模块数' },
        { field: 'breakingChanges', name: '破坏性变更' },
      ],
    },
  });
  chart.render();

  const renderTable = (rows: EnrichedPackage[]) => {
    const body = rows
      .map(
        (item) => `<tr>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;font-weight:500;">${item.pkg}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.from} → ${item.to}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.bump}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.riskScore}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;color:${LEVEL_COLORS[item.level]};font-weight:600;">${item.level}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.affectedModules}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.breakingChanges}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.testCoverage}%</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${item.hasSecurityAdvisory ? '是' : '否'}</td>
        </tr>`
      )
      .join('');
    tableHost.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left;">
      <thead>
        <tr style="background:#F3F4F6;color:#374151;">
          <th style="padding:8px 10px;">包名</th>
          <th style="padding:8px 10px;">版本变化</th>
          <th style="padding:8px 10px;">跨度</th>
          <th style="padding:8px 10px;">风险分</th>
          <th style="padding:8px 10px;">等级</th>
          <th style="padding:8px 10px;">影响模块</th>
          <th style="padding:8px 10px;">破坏性变更</th>
          <th style="padding:8px 10px;">测试覆盖率</th>
          <th style="padding:8px 10px;">安全通告</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
    </table>`;
  };

  const applyFilter = (mode: FilterMode) => {
    const filtered = filterPackages(allItems, mode);
    for (const [key, btn] of buttons.entries()) {
      const active = key === mode;
      btn.style.background = active ? '#1F2937' : '#FFFFFF';
      btn.style.color = active ? '#FFFFFF' : '#374151';
    }
    statusNote.textContent = `当前显示 ${filtered.length} / ${totalCount} 个依赖`;
    chart.changeData(filtered);
    chart.render();
    renderTable(filtered);
  };

  const listeners: Array<() => void> = [];
  for (const [mode, label] of filterLabels) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText =
      'padding: 6px 12px; border: 1px solid #D1D5DB; border-radius: 6px; font-size: 13px; cursor: pointer; background: #FFFFFF; color: #374151;';
    const onClick = () => applyFilter(mode);
    btn.addEventListener('click', onClick);
    listeners.push(() => btn.removeEventListener('click', onClick));
    buttons.set(mode, btn);
    toolbar.appendChild(btn);
  }
  toolbar.appendChild(statusNote);
  applyFilter('all');

  return () => {
    for (const cleanup of listeners) cleanup();
    chart.destroy();
    wrapper.remove();
  };
}

if (typeof document !== 'undefined' && document.getElementById('container')) {
  mountDependencyUpgradeTriage('container');
}
