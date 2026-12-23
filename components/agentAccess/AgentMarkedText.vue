<!--
	Text an agent sent, as an approver reads it: plain text (never HTML), with each character outside ASCII marked and
	named by its code point. A render function, so that no whitespace is added inside a <pre>.
-->
<script lang="ts">
import { Fragment, defineComponent, h } from 'vue';
import { markNonAscii } from '~/utils/agentAccess';

export default defineComponent({
	props: { text: { type: String, required: true } },
	setup(props) {
		return () => h(Fragment, null, markNonAscii(props.text).map(part => (part.mark
			? h('mark', { class: 'rounded-sm bg-app-warn-bg px-0.5 text-app-warn', title: part.code }, [
					part.text,
					h('span', { class: 'sr-only' }, ` (${part.code})`),
				])
			: part.text)));
	},
});
</script>
