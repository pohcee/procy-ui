<br>
<p align="center">
    <img src="./public/img/procy-hero.svg" alt="Procy: the clever raccoon sneaking a secure tunnel under a firewall to a server" width="100%">
</p>

<h1 align="center"> Procy UI </h1>

<p align="center">
Manage remote systems with ease
</p>

<br/>

<p align="center">
    <img src="./public/procy-screenshot.png" alt="Procy screenshot" width="800" height="auto" />
</p>

# Procy UI

- [Website and documentation](https://procy.sh/docs/)
- [Procy server](https://github.com/pohcee/procy-server)

Welcome to the web UI of Procy, an open-source remote server manager without the hassle of VPNs. Procy takes its name from *Procyon callidus*, Latin for "the clever raccoon"; read the
[naming story](https://procy.sh/docs/#why-procy). This project is built with Nuxt 4 to create a seamless and responsive user interface for managing remote systems securely.

## Hosted or self-hosted

- **Hosted (preview):** we run Procy for you at [procy.sh](https://procy.sh), web UI included. Sign up with Google and start with a
  free trial, no payment method needed. See [getting started on procy.sh](https://procy.sh/docs/hosted/getting-started/).
- **Self-hosted:** install a release of this UI on your own Procy server. See
  [web UI](https://procy.sh/docs/self-hosting/web-ui/) in the documentation.

Both run the same open source software. The rest of this page is for working on the UI itself.

## Getting started
---

### Install
```
git clone git@github.com:pohcee/procy-ui.git
cd procy-ui
yarn install
```


### Configuration

Start to fill out your env file. The most import variable is `NUXT_API_URL`
That should be the URL of your Procy server.

```
cp .env.example .env
yarn dev

```

#### Cors configuration

During the developement to allow cross-origin resource sharing (CORS) for all domains in the Procy server, you need to modify rportd.config file. This is useful because in development your front-end is on different domain than your back0end.

1. Open your `rportd.conf` file (path: `/etc/rport/rportd.conf`).
2. In the `[api]` section, locate or add the cors settings.
3. Update the setting to allow all origins by setting it to `*`:

```conf
[api]
# Other configurations

## Allowed origins for cross-origin requests.
cors = ["*"]

```

This configuration will enable requests from all domains, which is useful for development purposes. For production, it's recommended to specify a list of allowed domains or leave it empty.

4. Save the changes and restart the `rportd` service to apply the new configuration:
```bash
sudo systemctl restart rportd
```

### Credits
- Procy UI started as [openrport-ui](https://github.com/openrport/openrport-ui). Thanks to Castro Alhdo and the
  OpenRPort contributors for the foundation.
- Thanks to [Johan Cabeza](https://github.com/cryptodev4) for the great work on the original design.

## License

Procy UI is licensed under the [GNU Affero General Public License v3.0](LICENSE). It is a modified version of
openrport-ui, which is also AGPL-3.0; see [NOTICE](NOTICE). If you run a modified version as a network service, you
must offer its source code to that service's users.
