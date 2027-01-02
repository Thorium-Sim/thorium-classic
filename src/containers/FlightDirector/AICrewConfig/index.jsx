import React, {useState} from "react";
import {Container, Button, Input} from "helpers/reactstrap";
import {useQuery, useMutation} from "react-apollo";
import gql from "graphql-tag.macro";

const AI_CONFIG_QUERY = gql`
  query AICrewConfig {
    thorium {
      aiCrewEnabled
      ollamaConfig {
        url
        model
      }
    }
  }
`;

const SET_AI_CREW_ENABLED = gql`
  mutation SetAICrewEnabled($enabled: Boolean!) {
    setAICrewEnabled(enabled: $enabled)
  }
`;

const UPDATE_OLLAMA_CONFIG = gql`
  mutation UpdateOllamaConfig($url: String, $model: String) {
    updateOllamaConfig(url: $url, model: $model)
  }
`;

const TEST_CONNECTION = gql`
  query TestOllamaConnection {
    testOllamaConnection {
      connected
      model
      error
    }
  }
`;

const AICrewConfig = () => {
  const {loading, data} = useQuery(AI_CONFIG_QUERY);
  const [setAICrewEnabled] = useMutation(SET_AI_CREW_ENABLED, {
    refetchQueries: [{query: AI_CONFIG_QUERY}],
  });
  const [updateOllamaConfig] = useMutation(UPDATE_OLLAMA_CONFIG, {
    refetchQueries: [{query: AI_CONFIG_QUERY}],
  });
  const [connectionStatus, setConnectionStatus] = useState(null);
  const [testLoading, setTestLoading] = useState(false);
  const {refetch: testConnection} = useQuery(TEST_CONNECTION, {skip: true});

  if (loading) return <p>Loading…</p>;

  const aiCrewEnabled = data?.thorium?.aiCrewEnabled ?? false;
  const ollama = data?.thorium?.ollamaConfig ?? {url: "http://localhost:11434", model: "llama3.2"};

  const handleTest = async () => {
    setTestLoading(true);
    setConnectionStatus(null);
    try {
      const {data} = await testConnection();
      setConnectionStatus(data?.testOllamaConnection ?? {connected: false, error: "No response"});
    } catch (err) {
      setConnectionStatus({connected: false, error: err.message});
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <Container className="fd-settings">
      <h1>AI Crew</h1>

      <section>
        <p>
          AI Crew lets your crew stations automatically suggest replies to student
          messages — so your doctor, engineer, or security officer stays in character
          without the Flight Director typing every response. The Flight Director
          reviews and approves every reply before students see it.
        </p>
        <div>
          <small>
            Requires Ollama — a free, open-source tool that runs AI models locally
            on this computer. No internet connection or API keys required.
            Download at{" "}
            <a href="https://ollama.com" target="_blank" rel="noreferrer">
              ollama.com
            </a>
            , then run: <code>ollama pull llama3.2</code>
          </small>
        </div>
      </section>

      <section>
        <label>
          <input
            type="checkbox"
            checked={aiCrewEnabled}
            onChange={e => setAICrewEnabled({variables: {enabled: e.target.checked}})}
          />{" "}
          Enable AI Crew
          <div>
            <small>
              When enabled, crew stations can generate suggested replies to student
              messages. Each station must also be individually enabled from the
              AI Crew panel in your Core layout.
            </small>
          </div>
        </label>
      </section>

      <section>
        <h3>Ollama Connection</h3>
        <div style={{display: "flex", gap: 16, marginBottom: 8}}>
          <div style={{flex: 2}}>
            <label style={{display: "block", marginBottom: 4}}>Ollama URL</label>
            <Input
              defaultValue={ollama.url}
              onBlur={e => updateOllamaConfig({variables: {url: e.target.value}})}
            />
          </div>
          <div style={{flex: 1}}>
            <label style={{display: "block", marginBottom: 4}}>Model</label>
            <Input
              defaultValue={ollama.model}
              onBlur={e => updateOllamaConfig({variables: {model: e.target.value}})}
            />
          </div>
        </div>
        <div style={{marginBottom: 12}}>
          <small>
            Recommended: llama3.1:8b or phi4 — better character consistency than llama3.2.
            Any model installed in Ollama will work.
          </small>
        </div>
        <div>
          <Button onClick={handleTest} disabled={testLoading}>
            {testLoading ? "Testing…" : "Test Connection"}
          </Button>
          {connectionStatus && (
            <div style={{marginTop: 6}}>
              <small style={{color: connectionStatus.connected ? "#28a745" : "#dc3545"}}>
                {connectionStatus.connected
                  ? `✓ Connected — model: ${connectionStatus.model}`
                  : `✗ Not connected — ${connectionStatus.error}`}
              </small>
            </div>
          )}
        </div>
      </section>

      <section>
        <h3>Getting Started</h3>
        <div>
          <small>
            1. Enable AI Crew above and verify the Ollama connection.
            <br />
            2. Start a flight and open the Core view.
            <br />
            3. Add the <strong>AI Crew</strong> panel to your Core layout.
            <br />
            4. Select a crew station in the panel and toggle AI Crew ON.
          </small>
        </div>
        <div style={{marginTop: 8}}>
          <small>
            Need help?{" "}
            <a
              href="https://github.com/Thorium-Sim/thorium-classic/blob/master/AI_FEATURE.md"
              target="_blank"
              rel="noreferrer"
            >
              View the setup guide on GitHub →
            </a>
          </small>
        </div>
      </section>
    </Container>
  );
};

export default AICrewConfig;
