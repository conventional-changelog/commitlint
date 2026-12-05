module.exports = {
	rules: { "staged-files": [2, "always"] },
	plugins: [
		{
			rules: {
				"staged-files": async (_parsed, _when, _value, context) => {
					const files = await context?.getStagedFiles?.();
					console.log(JSON.stringify(files ?? null));
					return [true];
				},
			},
		},
	],
};
