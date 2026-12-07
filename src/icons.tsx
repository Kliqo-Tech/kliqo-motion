const paths = {
	library: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
	editor: "M6 7a2 2 0 1 0 0-.01M6 17a2 2 0 1 0 0-.01M8 8l12 9M8 16l12-9",
	monitors: "M3 5h18v11H3zM9 20h6M12 16v4",
	settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6",
	about: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01",
	import: "M12 4v11M7 10l5 5 5-5M4 20h16",
	search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20",
	star: "M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.8 5.4-.7z",
	refresh: "M20 5v5h-5M19.500 10a8 8 0 1 0 .3 4",
	play: "M8 5l11 7-11 7z",
	pause: "M8 5v14M16 5v14",
	stop: "M6 6h12v12H6z",
	rename: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
	trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
	check: "M5 12l5 5 9-10",
	shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z",
	copy: "M9 9h11v11H9zM5 15H4V4h11v1",
};

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
	return (
		<svg
			className="icon"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d={paths[name]} />
		</svg>
	);
}
