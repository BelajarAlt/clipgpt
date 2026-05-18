type SaveProjectInput = {
  projectId: string;
  title: string;
  provider: string;
  clips: unknown;
};

export async function saveProjectIfConfigured(input: SaveProjectInput) {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return { saved: false, reason: "Supabase is not configured." };
  }

  const response = await fetch(`${url}/rest/v1/projects`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify({
      id: input.projectId,
      title: input.title,
      provider: input.provider,
      clips: input.clips
    })
  });

  if (!response.ok) {
    return { saved: false, reason: await response.text() };
  }
  return { saved: true };
}

