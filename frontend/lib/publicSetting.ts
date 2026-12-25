import { askApi } from "./speed/answers";

/** One of the site's settings that every page reads. */
export interface PublicSetting<T> {
  /** For drawing a page: never fails, the built-in value stands in for one that could not be read. */
  (): Promise<T>;
  /** For the owner's form: rejects instead, since a stand-in shown there would be saved over the real value. */
  stored: () => Promise<T>;
}

export function publicSetting<Sent, T = Sent>(path: string, builtIn: T, read: (sent: Sent) => T = (sent) => sent as unknown as T): PublicSetting<T> {
  const stored = async () => {
    const response = await askApi(path);
    if (!response.ok) throw new Error(`GET ${path} → ${response.status}`);
    return read((await response.json()) as Sent);
  };
  return Object.assign(() => stored().catch(() => builtIn), { stored });
}
