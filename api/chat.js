    } catch (error) {
        console.error("SPACE STUDIO AI error:", error);

        return res.status(500).json({
            error: error.message || "Unknown server error"
        });
    }
