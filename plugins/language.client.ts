import { homeLanguage, homePath } from '~/utils/homePath';

/**
 * Loads the language before the first page shows, and follows website addresses (/de). A visitor of "/" whose language
 * is another one goes on to its address; signed-in users and servers without a website were sent on before that
 * (middleware/auth.global.ts).
 */
export default defineNuxtPlugin(async () => {
	const { enter, preferred } = useLanguage();
	addRouteMiddleware('language', async (to) => {
		if (homeLanguage(to.path) === 'en') {
			const code = preferred();
			if (code !== 'en') return navigateTo({ path: homePath(code), query: to.query, hash: to.hash }, { replace: true });
		}
		await enter(to.path);
	}, { global: true });
	await enter(window.location.pathname);
});
