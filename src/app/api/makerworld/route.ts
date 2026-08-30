type MakerWorldDesign = {
  id: number;
  title: string;
  slug?: string;
  coverUrl?: string;
  designCreator?: { name?: string; avatar?: string };
};

function getModelId(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname !== "makerworld.com" && url.hostname !== "www.makerworld.com") return null;
    return url.pathname.match(/\/models\/(\d+)/)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function loadModel(sourceUrl: string) {
  const makerworldId = getModelId(sourceUrl);
  if (!makerworldId) return { link: sourceUrl, error: "Link inválido do MakerWorld" };

  try {
    const response = await fetch(`https://api.bambulab.com/v1/design-service/design/${makerworldId}`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`MakerWorld respondeu ${response.status}`);
    const design = (await response.json()) as MakerWorldDesign;
    return {
      makerworldId: String(design.id || makerworldId),
      link: `https://makerworld.com/en/models/${design.id || makerworldId}${design.slug ? `-${design.slug}` : ""}`,
      name: design.title || `Modelo ${makerworldId}`,
      thumbnailUrl: design.coverUrl || "",
      creatorName: design.designCreator?.name || "",
      creatorAvatarUrl: design.designCreator?.avatar || "",
    };
  } catch {
    return { makerworldId, link: sourceUrl, error: "Não foi possível consultar este modelo" };
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { urls?: unknown } | null;
  if (!body || !Array.isArray(body.urls)) return Response.json({ error: "Envie uma lista de links" }, { status: 400 });
  const urls = [...new Set(body.urls.filter((url): url is string => typeof url === "string"))].slice(0, 10);
  return Response.json({ models: await Promise.all(urls.map(loadModel)) });
}
