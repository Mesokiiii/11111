import { NextRequest, NextResponse } from 'next/server';
import { fetchCampusAnalytics } from '@/lib/mlai/campusGraph';

export async function GET(request: NextRequest) {
  const refresh = request.nextUrl.searchParams.get('refresh') === '1';

  try {
    const payload = await fetchCampusAnalytics(refresh);
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to fetch campus analytics';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
