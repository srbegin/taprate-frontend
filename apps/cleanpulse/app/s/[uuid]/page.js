// app/s/[uuid]/page.js
import SurveyClient from '@platform/shared/survey/SurveyClient'
import { getSurveyData } from '@platform/shared/api/server'

export default async function SurveyPage({ params }) {
  const { uuid } = await params
  const data = await getSurveyData(uuid)

  // Don't hard-404 — an expired/consumed token should show a friendly screen
  return <SurveyClient sessionToken={uuid} data={data} />
}

export async function generateMetadata({ params }) {
  const { uuid } = await params
  const data = await getSurveyData(uuid)
  const asksRating = data?.survey?.questions?.some(q => q.question_type !== 'issues')
  return {
    title: data?.location_name
      ? `${data.location_name} — ${asksRating ? 'Rate Your Experience' : 'Report a Problem'}`
      : 'Survey',
    description: data?.survey?.questions?.[0]?.question || 'Share your feedback',
  }
}
