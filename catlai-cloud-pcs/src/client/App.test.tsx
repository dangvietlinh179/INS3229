import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from './i18n/LanguageContext';
import Layout, { NAV_TABS } from './components/Layout';
import FormulaCard from './components/FormulaCard';
import { CollapsibleSection, KpiStatCard, SubTabs } from './components/UiPrimitives';
import OverviewPage from './pages/OverviewPage';
import PcsPortalPage from './pages/PcsPortalPage';
import TasGatePage from './pages/TasGatePage';
import QueueKpiLabPage from './pages/QueueKpiLabPage';
import EvaluationPage from './pages/EvaluationPage';
import RoadmapQaPage from './pages/RoadmapQaPage';

function renderWithLang(node: React.ReactElement): string {
  return renderToStaticMarkup(<LanguageProvider>{node}</LanguageProvider>);
}

describe('Client UI Redesign — Clean Rendering & Core Content Integrity', () => {
  it('renders Layout with all 6 navigation tabs and minimal footer', () => {
    const html = renderWithLang(
      <Layout activeTab="overview" onSelectTab={() => {}}>
        <div>Body</div>
      </Layout>
    );
    expect(NAV_TABS).toHaveLength(6);
    expect(html).toContain('Cat Lai PCS');
    expect(html).toContain('Overview');
    expect(html).toContain('PCS Portal');
    expect(html).toContain('TAS &amp; Gate');
    expect(html).toContain('Simulation');
    expect(html).toContain('Cost–Benefit');
    expect(html).toContain('Roadmap &amp; Q&amp;A');
    expect(html).toContain('/Group12_Final_Model.xlsx');
  });

  it('keeps CollapsibleSection and FormulaCard details collapsed by default for progressive disclosure', () => {
    const collapsedHtml = renderToStaticMarkup(
      <CollapsibleSection title="Advanced Details">
        <div>HIDDEN_DETAIL_MARKER</div>
      </CollapsibleSection>
    );
    expect(collapsedHtml).toContain('Advanced Details');
    expect(collapsedHtml).not.toContain('HIDDEN_DETAIL_MARKER');

    const openHtml = renderToStaticMarkup(
      <CollapsibleSection title="Advanced Details" defaultOpen>
        <div>VISIBLE_DETAIL_MARKER</div>
      </CollapsibleSection>
    );
    expect(openHtml).toContain('VISIBLE_DETAIL_MARKER');

    const formulaCollapsed = renderWithLang(
      <FormulaCard
        eqNumber="Eq. (8)"
        titleEn="Turnaround"
        titleVi="Quay vòng"
        symbolicFormula="TTT = W + s + Tyard + Tout"
        asIsStep="STEP_AS_IS_SECRET"
        currentStep="STEP_CURRENT_SECRET"
        asIsValue="58.5m"
        currentValue="34.3m"
      />
    );
    expect(formulaCollapsed).toContain('58.5m');
    expect(formulaCollapsed).toContain('34.3m');
    expect(formulaCollapsed).not.toContain('STEP_AS_IS_SECRET');

    const formulaExpanded = renderWithLang(
      <FormulaCard
        eqNumber="Eq. (8)"
        titleEn="Turnaround"
        titleVi="Quay vòng"
        symbolicFormula="TTT = W + s + Tyard + Tout"
        asIsStep="STEP_AS_IS_SECRET"
        currentStep="STEP_CURRENT_SECRET"
        asIsValue="58.5m"
        currentValue="34.3m"
        defaultExpanded
      />
    );
    expect(formulaExpanded).toContain('STEP_AS_IS_SECRET');
    expect(formulaExpanded).toContain('STEP_CURRENT_SECRET');
  });

  it('renders SubTabs and KpiStatCard cleanly', () => {
    const html = renderToStaticMarkup(
      <>
        <KpiStatCard label="Peak Queue" value="4.5 trucks" delta="-96%" detail="from 121" />
        <SubTabs
          activeId="a"
          onChange={() => {}}
          tabs={[
            { id: 'a', label: 'Tab A', badge: 3 },
            { id: 'b', label: 'Tab B' },
          ]}
        />
      </>
    );
    expect(html).toContain('4.5 trucks');
    expect(html).toContain('Tab A');
    expect(html).toContain('aria-selected="true"');
  });

  it('renders all 6 redesigned pages without throwing and preserves key metrics & links', () => {
    const overviewHtml = renderWithLang(<OverviewPage />);
    expect(overviewHtml).toContain('34.3 min');
    expect(overviewHtml).toContain('4.5 trucks');
    expect(overviewHtml).toContain('98.3%');
    expect(overviewHtml).toContain('8,710');
    expect(overviewHtml).toContain('1.70 kg');

    const pcsHtml = renderWithLang(<PcsPortalPage />);
    expect(pcsHtml).toContain('Cloud PCS Workspace');
    expect(pcsHtml).toContain('Shipping Line');
    expect(pcsHtml).toContain('Forwarder');
    expect(pcsHtml).toContain('Customs');

    const tasHtml = renderWithLang(<TasGatePage />);
    expect(tasHtml).toContain('Truck Appointment &amp; Smart Gate');
    expect(tasHtml).toContain('153');

    const labHtml = renderWithLang(<QueueKpiLabPage />);
    expect(labHtml).toContain('Queue Simulation &amp; KPI Lab');
    expect(labHtml).toContain('S0 As-is');
    expect(labHtml).toContain('S3 PCS+TAS');
    expect(labHtml).toContain('KPI 1 · Turnaround');
    expect(labHtml).toContain('/Group12_Final_Model.xlsx');
    expect(labHtml).toContain('/catlai_queue_model.csv');

    const whatIfHtml = renderWithLang(<QueueKpiLabPage initialTab="whatif" />);
    expect(whatIfHtml).toContain('1. Daily Traffic Volume (N)');
    expect(whatIfHtml).toContain('2. Active Gate Lanes (L)');
    expect(whatIfHtml).toContain('3. Gate Service Time (s)');
    expect(whatIfHtml).toContain('Run 200-Day Browser DES Simulation');
    expect(whatIfHtml).toContain('Live Hourly Queue &amp; Wait');

    const evalHtml = renderWithLang(<EvaluationPage />);
    expect(evalHtml).toContain('2,929');
    expect(evalHtml).toContain('31.1');
    expect(evalHtml).toContain('2,937');

    const roadmapHtml = renderWithLang(<RoadmapQaPage />);
    expect(roadmapHtml).toContain('Implementation Roadmap &amp; Viva Q&amp;A');
    expect(roadmapHtml).toContain('Phase 0');
    expect(roadmapHtml).toContain('Phase 3');
  });

  it('renders clean Vietnamese copy across pages when stored language is vi', () => {
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => (key === 'catlai_pcs_lang' ? 'vi' : null),
          setItem: () => {},
        },
      },
    });
    try {
      const layoutVi = renderWithLang(
        <Layout activeTab="overview" onSelectTab={() => {}}>
          <OverviewPage />
        </Layout>
      );
      expect(layoutVi).toContain('Tổng quan');
      expect(layoutVi).toContain('Cổng PCS');
      expect(layoutVi).toContain('Đặt lịch &amp; Cổng');
      expect(layoutVi).toContain('Hệ thống Cảng Đám mây &amp; Đặt lịch Cát Lái');
      expect(layoutVi).toContain('Quay vòng xe (TTT)');
      expect(layoutVi).toContain('Chi phí chứng từ');

      const pcsVi = renderWithLang(<PcsPortalPage />);
      expect(pcsVi).toContain('Cổng Vận hành Cloud PCS');

      const tasVi = renderWithLang(<TasGatePage />);
      expect(tasVi).toContain('Đặt lịch Xe (TAS) &amp; Cổng Thông minh');
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});
