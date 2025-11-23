-- server.lua

-- Manejador para el evento 'playerConnecting'
AddEventHandler('playerConnecting', function(playerName, setKickReason, deferrals)
    -- 'source' es el ID de servidor temporal (Server ID) del jugador
    local playerSource = source

    -- Obtener todos los identificadores del jugador
    local identifiers = GetPlayerIdentifiers(playerSource)
    local licenseId = "No Encontrado"
    local rockstarId = "No Encontrado"

    -- Iterar sobre los identificadores para encontrar la licencia y el ID de Rockstar
    for _, identifier in ipairs(identifiers) do
        if string.match(identifier, "license:") then
            -- Este es el identificador de licencia de Rockstar (Rockstar License ID)
            licenseId = identifier
        elseif string.match(identifier, "rockstar:") then
            -- Este es el ID de Rockstar Social Club
            rockstarId = identifier
        end
    end

    -- Imprimir la información en la consola del servidor
    print("--------------------------------------------------")
    print("🎮 ¡Nuevo Jugador Conectado! 🎮")
    print("Nombre del Jugador: " .. playerName)
    print("ID de Servidor (Source): " .. playerSource)
    print("Rockstar License ID (Permanente): " .. licenseId)
    print("Rockstar Social Club ID: " .. rockstarId)
    print("--------------------------------------------------")

end)
