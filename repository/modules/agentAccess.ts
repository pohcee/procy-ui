import { HttpFactory, HttpMethod } from '~/repository/factory';
import { httpStatusOf } from '~/utils/apiStatus';
import {
	agentBody, callsQuery, parseAgent, parseAgents, parseCalls, parseEndpoint, parseSettings, parseToken, parseTokens,
	parseRequestDetails, parseTool, parseTools, toolBody,
	type Agent, type AgentRequestDetails, type AgentCall, type AgentForm, type AgentSettings, type AgentToken, type CallsFilter, type Tool,
} from '~/utils/agentAccess';

const noFeature = () => Object.assign(new Error('This server doesn’t have AI agent access'), { status: 404 });

const must = <T>(v: T | null): T => {
	if (v === null) throw noFeature();
	return v;
};

/** AI agent access (administrators). Every route answers 404 on an older server. */
class AgentAccessModule extends HttpFactory {
	private RESOURCE = '/api/v1/agent-access';

	private agentUrl(id: string) {
		return `${this.RESOURCE}/agents/${encodeURIComponent(id)}`;
	}

	private toolUrl(id: string) {
		return `${this.RESOURCE}/tools/${encodeURIComponent(id)}`;
	}

	/** The switch, or null on a server without the feature (404, or an answer that is no settings). One try. */
	async settings(): Promise<AgentSettings | null> {
		try {
			return parseSettings(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/settings`, undefined, { retry: false, timeout: 10_000 }));
		}
		catch (e) {
			if (httpStatusOf(e) === 404) return null;
			throw e;
		}
	}

	/** Turning it off stops all agents: running calls are cut on every node within seconds. */
	async saveSettings(enabled: boolean): Promise<AgentSettings> {
		return must(parseSettings(await this.call<unknown>(HttpMethod.PUT, `${this.RESOURCE}/settings`, { enabled })));
	}

	async endpoint(): Promise<string> {
		return parseEndpoint(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/endpoint`));
	}

	async agents(): Promise<Agent[]> {
		return must(parseAgents(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/agents`)));
	}

	async createAgent(body: AgentForm): Promise<Agent> {
		return must(parseAgent(await this.call<unknown>(HttpMethod.POST, `${this.RESOURCE}/agents`, agentBody(body))));
	}

	async saveAgent(id: string, body: AgentForm): Promise<Agent> {
		return must(parseAgent(await this.call<unknown>(HttpMethod.PUT, this.agentUrl(id), agentBody(body))));
	}

	async deleteAgent(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.agentUrl(id));
	}

	async tokens(agentId: string): Promise<AgentToken[]> {
		return must(parseTokens(await this.call<unknown>(HttpMethod.GET, `${this.agentUrl(agentId)}/tokens`)));
	}

	/** The answer holds the token itself, this once. */
	async createToken(agentId: string, body: { name: string; expires_at?: string }): Promise<AgentToken> {
		return must(parseToken(await this.call<unknown>(HttpMethod.POST, `${this.agentUrl(agentId)}/tokens`, body)));
	}

	async deleteToken(agentId: string, tokenId: string): Promise<void> {
		await this.call(HttpMethod.DELETE, `${this.agentUrl(agentId)}/tokens/${encodeURIComponent(tokenId)}`);
	}

	async tools(): Promise<Tool[]> {
		return must(parseTools(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/tools`)));
	}

	async tool(id: string): Promise<Tool> {
		return must(parseTool(await this.call<unknown>(HttpMethod.GET, this.toolUrl(id))));
	}

	async createTool(tool: Tool): Promise<Tool> {
		return must(parseTool(await this.call<unknown>(HttpMethod.POST, `${this.RESOURCE}/tools`, toolBody(tool))));
	}

	async saveTool(id: string, tool: Tool): Promise<Tool> {
		return must(parseTool(await this.call<unknown>(HttpMethod.PUT, this.toolUrl(id), toolBody(tool))));
	}

	async deleteTool(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.toolUrl(id));
	}

	/** The tool as agents see it (an MCP tool definition). */
	async definition(id: string): Promise<unknown> {
		const raw = await this.call<{ data?: unknown }>(HttpMethod.GET, `${this.toolUrl(id)}/definition`);
		return raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw;
	}

	/** What the approver of an agent's request is shown; null for a request no agent filed, or an older server. */
	async requestDetails(requestId: string): Promise<AgentRequestDetails | null> {
		try {
			return parseRequestDetails(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/requests/${encodeURIComponent(requestId)}`, undefined, { retry: false }));
		}
		catch (e) {
			if (httpStatusOf(e) === 404) return null;
			throw e;
		}
	}

	async calls(filter: CallsFilter = {}): Promise<AgentCall[]> {
		const q = callsQuery(filter);
		return must(parseCalls(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}/calls${q ? `?${q}` : ''}`)));
	}
}

export default AgentAccessModule;
