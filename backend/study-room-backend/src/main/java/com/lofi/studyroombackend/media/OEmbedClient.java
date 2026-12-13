package com.lofi.studyroombackend.media;

import java.util.Optional;

public interface OEmbedClient {
    Optional<OEmbedMetadata> fetch(ParsedMediaTarget target);
}
