/** The tab a key moves to from `at` in a row of `count`: arrows go round, Home and End go to the ends. Null when the row does not take the key. */
export function tabTarget(key: string, at: number, count: number): number | null {
    if (at < 0 || count === 0) return null;
    if (key === "ArrowRight") return (at + 1) % count;
    if (key === "ArrowLeft") return (at - 1 + count) % count;
    if (key === "Home") return 0;
    if (key === "End") return count - 1;
    return null;
}

type TabKey = {
    key: string;
    altKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    target: EventTarget | null;
    currentTarget: HTMLElement;
    preventDefault: () => void;
};

/** For a `role="tablist"`: moves to the tab a key asks for and opens it. Keys with a modifier are left to whoever owns them. */
export function onTabListKey(event: TabKey) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
    const at = tabTarget(event.key, tabs.indexOf(event.target as HTMLElement), tabs.length);
    if (at === null) return;
    event.preventDefault();
    tabs[at].focus();
    tabs[at].click();
}
