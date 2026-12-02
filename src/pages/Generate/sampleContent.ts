import type { ProductCategory } from '../../types/designSystem'

/**
 * Illustrative content for the Studio's sample screen, per product category, so
 * the preview reads like the product being designed. These are placeholder
 * figures inside a mock screen, never metrics about the user's work.
 */
export interface SampleScreen {
  nav: string[]
  kpis: { label: string; value: string; delta: string; down?: boolean }[]
  chart: string
  bars: string
}

const SAMPLES: Record<ProductCategory, SampleScreen> = {
  saas: {
    nav: ['Dashboard', 'Workflows', 'Reports', 'Customers', 'Integrations', 'Settings'],
    kpis: [{ label: 'Active accounts', value: '1,248', delta: '+8%' }, { label: 'Open tickets', value: '56', delta: '-4%', down: true }, { label: 'Automations run', value: '18.2k', delta: '+12%' }, { label: 'Uptime', value: '99.9%', delta: '+0.1%' }],
    chart: 'Usage overview',
    bars: 'New accounts',
  },
  fintech: {
    nav: ['Dashboard', 'Transactions', 'Invoices', 'Customers', 'Reports', 'Settings'],
    kpis: [{ label: 'Total revenue', value: '$124,000', delta: '+12%' }, { label: 'Active users', value: '1,248', delta: '+8%' }, { label: 'Pending invoices', value: '56', delta: '-4%', down: true }, { label: 'Settled today', value: '98.4%', delta: '+0.6%' }],
    chart: 'Revenue overview',
    bars: 'Payments volume',
  },
  healthcare: {
    nav: ['Today', 'Patients', 'Appointments', 'Messages', 'Records', 'Settings'],
    kpis: [{ label: 'Appointments', value: '42', delta: '+5%' }, { label: 'Patients seen', value: '318', delta: '+9%' }, { label: 'Pending results', value: '17', delta: '-3%', down: true }, { label: 'On-time rate', value: '94%', delta: '+2%' }],
    chart: 'Visits this week',
    bars: 'Referrals',
  },
  ecommerce: {
    nav: ['Overview', 'Orders', 'Products', 'Customers', 'Discounts', 'Settings'],
    kpis: [{ label: 'Net sales', value: '$48,210', delta: '+14%' }, { label: 'Orders', value: '1,902', delta: '+6%' }, { label: 'Returns', value: '38', delta: '-2%', down: true }, { label: 'Conversion', value: '3.4%', delta: '+0.3%' }],
    chart: 'Sales overview',
    bars: 'Orders by day',
  },
  'developer-tools': {
    nav: ['Overview', 'Deployments', 'Logs', 'API keys', 'Usage', 'Settings'],
    kpis: [{ label: 'Requests', value: '2.4M', delta: '+11%' }, { label: 'Deployments', value: '86', delta: '+4%' }, { label: 'Error rate', value: '0.21%', delta: '-0.05%', down: true }, { label: 'p95 latency', value: '182 ms', delta: '-6%' }],
    chart: 'Traffic',
    bars: 'Builds',
  },
  education: {
    nav: ['Home', 'Courses', 'Assignments', 'Students', 'Grades', 'Settings'],
    kpis: [{ label: 'Enrolled', value: '2,310', delta: '+7%' }, { label: 'Completion', value: '68%', delta: '+3%' }, { label: 'Overdue', value: '24', delta: '-5%', down: true }, { label: 'Avg. score', value: '82', delta: '+1' }],
    chart: 'Weekly activity',
    bars: 'Submissions',
  },
  media: {
    nav: ['Home', 'Stories', 'Drafts', 'Authors', 'Analytics', 'Settings'],
    kpis: [{ label: 'Readers', value: '84.2k', delta: '+9%' }, { label: 'Published', value: '126', delta: '+4%' }, { label: 'Bounce rate', value: '41%', delta: '-2%', down: true }, { label: 'Read time', value: '3m 40s', delta: '+12s' }],
    chart: 'Audience',
    bars: 'Stories per day',
  },
  productivity: {
    nav: ['Home', 'Projects', 'Tasks', 'Docs', 'Calendar', 'Settings'],
    kpis: [{ label: 'Tasks done', value: '412', delta: '+15%' }, { label: 'Active projects', value: '28', delta: '+2' }, { label: 'Overdue', value: '9', delta: '-3', down: true }, { label: 'Focus time', value: '21 h', delta: '+4 h' }],
    chart: 'Throughput',
    bars: 'Tasks by day',
  },
  consumer: {
    nav: ['Home', 'Discover', 'Activity', 'Friends', 'Saved', 'Settings'],
    kpis: [{ label: 'Daily users', value: '12.8k', delta: '+6%' }, { label: 'Sessions', value: '41k', delta: '+10%' }, { label: 'Churned', value: '210', delta: '-8%', down: true }, { label: 'Rating', value: '4.7', delta: '+0.1' }],
    chart: 'Engagement',
    bars: 'Sign-ups',
  },
}

export const sampleFor = (category: ProductCategory): SampleScreen => SAMPLES[category] ?? SAMPLES.saas

/** A fixed, gently rising series so the chart shape never jumps while settings change */
export const SAMPLE_SERIES = [38, 52, 46, 40, 55, 62, 58, 71, 66, 80, 76, 92]
export const SAMPLE_BARS = [34, 28, 42, 50, 46, 64, 88]
export const SAMPLE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
