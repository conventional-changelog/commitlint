module.exports = {
	rules: {
		'type-enum': [2, 'always', ['type']],
		'scope-enum': [2, 'always', ['scope']],
		'subject-empty': [2, 'never']
	},
	ignores: [
		(commit, user) => user.includes('49699333+dependabot[bot]@users.noreply.github.com')
	]
};
