import { a11ySnapshotPlugin } from "@web/test-runner-commands/plugins";

export default {
	files: "test/**/*.test.js",
	nodeResolve: true,
	plugins: [a11ySnapshotPlugin()],
};
