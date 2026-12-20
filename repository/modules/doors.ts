import { HttpFactory, HttpMethod } from '~/repository/factory';
import { httpStatusOf } from '~/utils/apiStatus';
import { parseDoor, parseDoors, type Door, type DoorInput } from '~/utils/doors';

const noDoors = () => new Error('This server doesn’t answer for tunnels between devices');

/** Tunnels between devices, "doors" in the API. Every route answers 404 on a server that has them turned off, or is older. */
class DoorsModule extends HttpFactory {
	private RESOURCE = '/api/v1/doors';

	private one(id: string) {
		return `${this.RESOURCE}/${encodeURIComponent(id)}`;
	}

	private read(raw: unknown): Door {
		const door = parseDoor((raw as { data?: unknown } | null)?.data);
		if (!door) throw noDoors();
		return door;
	}

	/**
	 * Whether the server has doors and the user may see them. It asks for the doors of no device: the server computes the
	 * status and today's counts of every door it lists. One try: the pages that ask work without an answer.
	 */
	async available(): Promise<boolean> {
		try {
			const query = new URLSearchParams({ 'filter[client_id]': '-' });
			return parseDoors(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}?${query}`, undefined, { retry: false, timeout: 10_000 })) !== null;
		}
		catch (e) {
			const status = httpStatusOf(e);
			if (status === 404 || status === 403) return false;
			throw e;
		}
	}

	/**
	 * All doors the user may see, or those of one device (as entry or exit). An answer that is no list, such as the web
	 * page of an older server, counts as 404.
	 */
	async list(clientId?: string): Promise<Door[]> {
		const query = clientId ? `?${new URLSearchParams({ 'filter[client_id]': clientId })}` : '';
		const doors = parseDoors(await this.call<unknown>(HttpMethod.GET, `${this.RESOURCE}${query}`));
		if (!doors) throw Object.assign(noDoors(), { status: 404 });
		return doors;
	}

	async get(id: string): Promise<Door> {
		return this.read(await this.call<unknown>(HttpMethod.GET, this.one(id)));
	}

	async create(door: DoorInput): Promise<Door> {
		return this.read(await this.call<unknown>(HttpMethod.POST, this.RESOURCE, door));
	}

	/** Replaces the whole door. The server ends the connections that it no longer allows. */
	async update(id: string, door: DoorInput): Promise<Door> {
		return this.read(await this.call<unknown>(HttpMethod.PUT, this.one(id), door));
	}

	async delete(id: string): Promise<void> {
		await this.call(HttpMethod.DELETE, this.one(id));
	}
}

export default DoorsModule;
